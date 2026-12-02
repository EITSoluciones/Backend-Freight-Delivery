import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { Role } from './entities/role.entity';
import { DBErrorHandlerService } from 'src/common/database/db-error-handler.service';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import {
  SuccessResponseDto,
  PaginatedResponse,
} from 'src/common/dto/success-response.dto';
import { Permission } from './entities/permission.entity';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { LogsService } from 'src/logs/logs.service';
import { LogModule } from 'src/logs/enums/log-module.enum';
import { LogAction } from 'src/logs/enums/log-action.enum';
import { User } from 'src/users/entities/user.entity';
import { RolesRepository } from './repositories/roles.repository';
import { PROTECTED_ROLE_CODES, SUPER_ADMIN_ROLE_CODE } from 'src/common/constants/protected-roles.constant';

@Injectable()
export class RolesService {
  constructor(
    private readonly rolesRepository: RolesRepository,
    private readonly dbErrorHandler: DBErrorHandlerService,
    private readonly logsService: LogsService,
  ) {}

  /** Obtener Catálogo de Roles */
  async getRolesCatalog(currentUser: User): Promise<SuccessResponseDto<Role[]>> {
    const roles = await this.rolesRepository.findActiveRoles();
    const isSuperAdmin = currentUser.roles.some(r => r.code === SUPER_ADMIN_ROLE_CODE);
    const data = isSuperAdmin ? roles : roles.filter(r => r.code !== SUPER_ADMIN_ROLE_CODE);
    return new SuccessResponseDto(true, 'Roles obtenidos exitosamente!', data);
  }

  /** Obtener Catálogo de Permisos */
  async getPermissionsCatalog(): Promise<SuccessResponseDto<Permission[]>> {
    const permissions = await this.rolesRepository.findActivePermissions();

    return new SuccessResponseDto(
      true,
      'Permisos obtenidos exitosamente!',
      permissions,
    );
  }

  /** Crear Rol */
  async create(
    createRoleDto: CreateRoleDto,
    currentUser?: User,
  ): Promise<SuccessResponseDto<Role>> {
    try {
      const roleCategory = this.rolesRepository.createRole(createRoleDto);
      const savedRole = await this.rolesRepository.saveRole(roleCategory);

      await this.logsService.log(currentUser || null, {
        module: LogModule.ROLES,
        action: LogAction.CREATE,
        description: `Rol creado: ${savedRole.name}. UUID: ${savedRole.uuid}`,
        newData: { name: savedRole.name, code: savedRole.code },
      });

      return new SuccessResponseDto(
        true,
        'Rol Creado Exitosamente!',
        savedRole,
      );
    } catch (error) {
      this.dbErrorHandler.handleDBErrors(error);
    }
  }

  /** Obtener Roles */
  async findAll(
    paginationDto: PaginationDto,
    currentUser: User,
  ): Promise<PaginatedResponse<Role>> {
    const { limit = 10, page = 1 } = paginationDto;
    const isSuperAdmin = currentUser.roles.some(r => r.code === SUPER_ADMIN_ROLE_CODE);
    const excludeCodes = isSuperAdmin ? [] : [SUPER_ADMIN_ROLE_CODE];

    const [Roles, total] = await this.rolesRepository.findRoles(paginationDto, excludeCodes);

    return PaginatedResponse.create(
      Roles,
      total,
      page,
      limit,
      'Roles obtenidos exitosamente!',
    );
  }

  /** Obtener Rol */
  async findOne(uuid: string): Promise<SuccessResponseDto<Role>> {
    const role = await this.rolesRepository.findRoleByUuid(uuid);

    if (!role) {
      throw new NotFoundException(`El Rol con uuid ${uuid} no se encontró!`);
    }

    return new SuccessResponseDto(true, 'Rol obtenido exitosamente!', role);
  }

  /** Actualizar Rol */
  async update(
    uuid: string,
    updateRoleDto: UpdateRoleDto,
    currentUser?: User,
  ): Promise<SuccessResponseDto<Role>> {
    const roleToUpdate = await this.rolesRepository.findRoleByUuid(uuid);

    if (!roleToUpdate)
      throw new NotFoundException(`Rol con uuid: ${uuid} no encontrada`);

    if (updateRoleDto.is_active === false) {
      if (PROTECTED_ROLE_CODES.includes(roleToUpdate.code))
        throw new BadRequestException(
          'Este rol es un rol del sistema y no puede ser desactivado.',
        );

      const hasActiveUsers = await this.rolesRepository.hasActiveUsersAssigned(roleToUpdate.id);
      if (hasActiveUsers)
        throw new BadRequestException(
          'No es posible desactivar un rol con usuarios activos asignados.',
        );
    }

    try {
      const oldData = { ...roleToUpdate };
      Object.assign(roleToUpdate, updateRoleDto);
      const updatedRole = await this.rolesRepository.saveRole(roleToUpdate);

      await this.logsService.log(currentUser || null, {
        module: LogModule.ROLES,
        action: LogAction.UPDATE,
        description: `Rol actualizado: ${updatedRole.name}. UUID: ${updatedRole.uuid}`,
        oldData,
        newData: updateRoleDto,
      });

      return new SuccessResponseDto(
        true,
        'Rol actualizado exitosamente!',
        updatedRole,
      );
    } catch (error) {
      this.dbErrorHandler.handleDBErrors(error);
    }
  }

  /** Eliminar Role */
  async remove(
    uuid: string,
    currentUser?: User,
  ): Promise<SuccessResponseDto<Role>> {
    const role = await this.rolesRepository.findRoleByUuid(uuid);

    if (!role)
      throw new NotFoundException(`El Rol con uuid ${uuid} no se encontró!`);

    if (PROTECTED_ROLE_CODES.includes(role.code))
      throw new BadRequestException(
        'Este rol es un rol del sistema y no puede ser eliminado.',
      );

    const hasUsers = await this.rolesRepository.hasUsersAssigned(role.id);
    if (hasUsers)
      throw new BadRequestException(
        'No es posible eliminar un rol con usuarios asignados (activos o inactivos).',
      );

    await this.rolesRepository.softDeleteRoleByUuid(uuid);

    await this.logsService.log(currentUser || null, {
      module: LogModule.ROLES,
      action: LogAction.DELETE,
      description: `Rol eliminado: ${role.name}. UUID: ${role.uuid}`,
      oldData: { name: role.name, code: role.code },
    });

    return new SuccessResponseDto(true, 'Rol eliminado exitosamente!', role);
  }

  /** Obtener Módulos autorizados de Roles */

  async getAuthorizedModulesByRole(
    userRoles: Role[],
  ): Promise<SuccessResponseDto<any[]>> {
    const categoryMap = new Map<string, any>();

    userRoles.forEach((role) => {
      role.permissions?.forEach((permission) => {
        const module = permission.module;

        if (
          !permission.code.endsWith(':view') ||
          !module ||
          !module.is_active ||
          !module.module_category
        ) {
          return;
        }

        const category = module.module_category;

        if (!categoryMap.has(category.uuid)) {
          categoryMap.set(category.uuid, {
            group: category.name || 'General',
            active: category.is_active,
            sort_order: category.sort_order,
            items: new Map<string, any>(),
          });
        }

        const categoryEntry = categoryMap.get(category.uuid);

        if (!categoryEntry.items.has(module.uuid)) {
          categoryEntry.items.set(module.uuid, {
            icon: module.icon,
            name: module.name,
            description: module.description,
            route: module.url,
            active: module.is_active,
            sort_order: module.sort_order,
          });
        }
      });
    });

    const authModules = Array.from(categoryMap.values())
      .sort(
        (a, b) =>
          (a.sort_order ?? Number.MAX_SAFE_INTEGER) -
          (b.sort_order ?? Number.MAX_SAFE_INTEGER),
      )
      .map((category) => ({
        group: category.group,
        active: category.active,
        items: Array.from(category.items.values())
          .sort(
            (a: any, b: any) =>
              (a.sort_order ?? Number.MAX_SAFE_INTEGER) -
              (b.sort_order ?? Number.MAX_SAFE_INTEGER),
          )
          .map(({ sort_order, ...module }: any) => module),
      }));

    return new SuccessResponseDto(
      true,
      'Módulos Autorizados obtenidos exitosamente!',
      authModules,
    );
  }

  /** Obtener Permisos por Rol */
  async getPermissionsByRole(
    uuid: string,
  ): Promise<SuccessResponseDto<Permission[]>> {
    const role = await this.rolesRepository.findRoleByUuidWithPermissions(uuid);

    if (!role) {
      throw new NotFoundException(`El Rol con uuid ${uuid} no se encontró!`);
    }

    return new SuccessResponseDto(
      true,
      'Permisos obtenidos exitosamente!',
      role.permissions,
    );
  }

  /** Actualizar Permisos del Rol */
  async updatePermissionsByRole(
    uuid: string,
    updateRolePermissionsDto: UpdateRolePermissionsDto,
    currentUser?: User,
  ): Promise<SuccessResponseDto<Permission[]>> {
    const role = await this.rolesRepository.findRoleByUuidWithPermissions(uuid);

    if (!role)
      throw new NotFoundException(`Rol con uuid: ${uuid} no encontrada`);

    try {
      const oldPermissions = role.permissions.map((p) => p.uuid);

      const permissions =
        await this.rolesRepository.findActivePermissionsByUuids(
          updateRolePermissionsDto.permission_uuids,
        );

      if (
        permissions.length !==
        new Set(updateRolePermissionsDto.permission_uuids).size
      ) {
        throw new BadRequestException(
          'Uno o más permisos no existen o están inactivos',
        );
      }

      role.permissions = permissions;

      await this.rolesRepository.saveRole(role);

      await this.logsService.log(currentUser || null, {
        module: LogModule.ROLES,
        action: LogAction.UPDATE,
        description: `Permisos actualizados para rol: ${role.name}. UUID: ${role.uuid}`,
        oldData: { permissions: oldPermissions },
        newData: { permissions: updateRolePermissionsDto.permission_uuids },
      });

      return new SuccessResponseDto(
        true,
        `El Rol con uuid ${uuid} se ha actualizado exitosamente!`,
        role.permissions,
      );
    } catch (error) {
      this.dbErrorHandler.handleDBErrors(error);
    }
  }

  async UsersByRole(uuid: string): Promise<SuccessResponseDto<User[]>> {
    const role = await this.rolesRepository.findRoleByUuidWithUsers(uuid);

    if (!role) {
      throw new NotFoundException(`El Rol con uuid ${uuid} no se encontró!`);
    }

    return new SuccessResponseDto(
      true,
      'Usuarios obtenidos exitosamente!',
      role.user_roles.map((userRole) => userRole.user),
    );
  }
}
