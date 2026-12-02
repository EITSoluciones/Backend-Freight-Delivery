import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Platform } from 'src/platforms/entities/platform.entity';
import { Role } from 'src/roles/entities/role.entity';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import {
  SuccessResponseDto,
  PaginatedResponse,
} from 'src/common/dto/success-response.dto';
import * as bcrypt from 'bcrypt';
import { LogsService } from 'src/logs/logs.service';
import { LogModule } from 'src/logs/enums/log-module.enum';
import { LogAction } from 'src/logs/enums/log-action.enum';
import { UsersRepository } from './repositories/users.repository';
import { DBErrorHandlerService } from 'src/common/database/db-error-handler.service';
import { PlatformsRepository } from 'src/platforms/repositories/platforms.repository';
import { RolesRepository } from 'src/roles/repositories/roles.repository';
import { SUPER_ADMIN_ROLE_CODE } from 'src/common/constants/protected-roles.constant';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly platformsRepository: PlatformsRepository,
    private readonly rolesRepository: RolesRepository,
    private readonly logsService: LogsService,
    private readonly dbErrorHandler: DBErrorHandlerService,
  ) {}

  /** Crear Usuario */
  async create(
    createUserDto: CreateUserDto,
    currentUser?: User,
  ): Promise<SuccessResponseDto<User>> {
    try {
      const { password, platforms, roles, ...userData } = createUserDto;

      const existing = await this.usersRepository.findForUniquenessCheck(userData.email, userData.username);
      if (existing.length > 0) {
        if (existing.some(u => u.email === userData.email.toLowerCase().trim()))
          throw new ConflictException('El correo electrónico ya está registrado.');
        if (existing.some(u => u.username === userData.username.toLowerCase().trim()))
          throw new ConflictException('El nombre de usuario ya está en uso.');
      }

      const platformsIds = await this.findPlatformsByCode(platforms);
      const rolesIds = await this.findRolesByCode(roles);

      const user = this.usersRepository.create({
        ...userData,
        password: bcrypt.hashSync(password, 10),
        platforms: platformsIds,
      });

      const savedUser = await this.usersRepository.save(user);
      await this.usersRepository.assignRoles(savedUser, rolesIds);

      await this.logsService.log(currentUser || null, {
        module: LogModule.USERS,
        action: LogAction.CREATE,
        description: `Usuario creado: ${savedUser.username}. UUID: ${savedUser.uuid}`,
        newData: { username: savedUser.username, email: savedUser.email },
      });

      return new SuccessResponseDto(
        true,
        'Usuario Creado Exitosamente!',
        savedUser,
      );
    } catch (error) {
      this.dbErrorHandler.handleDBErrors(error);
    }
  }

  /** Obtener Usuarios */
  async findAll(
    paginationDto: PaginationDto,
    currentUser: User,
  ): Promise<PaginatedResponse<User>> {
    const { limit = 10, page = 1 } = paginationDto;
    const isSuperAdmin = currentUser.roles.some(r => r.code === SUPER_ADMIN_ROLE_CODE);
    const excludeRoleCodes = isSuperAdmin ? [] : [SUPER_ADMIN_ROLE_CODE];

    const [users, total] = await this.usersRepository.findAll(paginationDto, excludeRoleCodes);

    return PaginatedResponse.create(
      users,
      total,
      page,
      limit,
      'Usuarios obtenidos exitosamente!',
    );
  }

  async getUsersCatalog(): Promise<
    SuccessResponseDto<{ id: number; username: string }[]>
  > {
    const users = await this.usersRepository.findActiveCatalog();

    return new SuccessResponseDto(
      true,
      'Usuarios obtenidos exitosamente!',
      users.map(({ id, username }) => ({ id, username })),
    );
  }

  /** Buscar Usuario */
  async findOne(uuid: string): Promise<SuccessResponseDto<User>> {
    const user = await this.findUserByUuid(uuid);

    return new SuccessResponseDto(true, 'Usuario Encontrado!', user);
  }

  async getUsersByRole(roles: string): Promise<SuccessResponseDto<User[]>> {
    const users = await this.usersRepository.findByRoleCode(roles);

    return new SuccessResponseDto(
      true,
      'Usuarios obtenidos exitosamente!',
      users,
    );
  }

  /** Actualizar Parcialmente Usuario */
  async partialUpdate(
    uuid: string,
    updateUserDto: UpdateUserDto,
    currentUser?: User,
  ): Promise<SuccessResponseDto<User>> {
    const { password, platforms, roles, ...userDataToUpdate } = updateUserDto;

    try {
      const userToUpdate = await this.findUserByUuid(uuid);

      if (userDataToUpdate.is_active === true && !userToUpdate.is_active) {
        const inactiveRoles = userToUpdate.roles?.filter(r => !r.is_active) ?? [];
        if (inactiveRoles.length)
          throw new BadRequestException(
            'No se puede reactivar el usuario porque tiene roles inactivos asignados.',
          );
      }

      if (userDataToUpdate.email || userDataToUpdate.username) {
        const existing = await this.usersRepository.findForUniquenessCheck(
          userDataToUpdate.email,
          userDataToUpdate.username,
        );
        const conflict = existing.filter(u => u.uuid !== uuid);
        if (conflict.length > 0) {
          const normalizedEmail = userDataToUpdate.email?.toLowerCase().trim();
          const normalizedUsername = userDataToUpdate.username?.toLowerCase().trim();
          if (normalizedEmail && conflict.some(u => u.email === normalizedEmail))
            throw new ConflictException('El correo electrónico ya está registrado.');
          if (normalizedUsername && conflict.some(u => u.username === normalizedUsername))
            throw new ConflictException('El nombre de usuario ya está en uso.');
        }
      }

      const oldData = { ...userToUpdate };

      Object.assign(userToUpdate, userDataToUpdate);

      if (password) {
        userToUpdate.password = bcrypt.hashSync(password, 10);
      }

      if (platforms) {
        const platformsEntities = await this.findPlatformsByCode(platforms);
        userToUpdate.platforms = platformsEntities;
      }

      const updatedUser = await this.usersRepository.save(userToUpdate);

      if (roles) {
        const rolesEntities = await this.findRolesByCode(roles);
        await this.usersRepository.assignRoles(updatedUser, rolesEntities);
      }

      await this.logsService.log(currentUser || null, {
        module: LogModule.USERS,
        action: LogAction.UPDATE,
        description: `Usuario actualizado: ${updatedUser.username}. UUID: ${updatedUser.uuid}`,
        oldData,
        newData: {
          ...userDataToUpdate,
          ...(platforms && { platforms }),
          ...(roles && { roles }),
          ...(password && { password: '[updated]' }),
        },
      });

      return new SuccessResponseDto(
        true,
        'Usuario actualizado exitosamente!',
        updatedUser,
      );
    } catch (error) {
      this.dbErrorHandler.handleDBErrors(error);
    }
  }

  /** Eliminar Usuario */
  async remove(
    uuid: string,
    currentUser?: User,
  ): Promise<SuccessResponseDto<User>> {
    const user = await this.usersRepository.findByUuidWithoutRelations(uuid);

    if (!user) {
      throw new NotFoundException(
        `El usuario con uuid ${uuid} no se encontró!`,
      );
    }

    await this.usersRepository.softDeleteByUuid(uuid);

    await this.logsService.log(currentUser || null, {
      module: LogModule.USERS,
      action: LogAction.DELETE,
      description: `Usuario eliminado: ${user.username}. UUID: ${user.uuid}`,
      oldData: { username: user.username, email: user.email },
    });

    return new SuccessResponseDto(
      true,
      'Usuario eliminado exitosamente!',
      user,
    );
  }

  async findPlatformsByCode(codes: string[]): Promise<Platform[]> {
    const platformsIds = await this.platformsRepository.findByCodes(codes);
    const missingCodes = codes.filter(
      (code) => !platformsIds.some((p) => p.code === code),
    );
    if (missingCodes.length)
      throw new NotFoundException(
        `Plataformas no encontradas: ${missingCodes.join(', ')}`,
      );
    return platformsIds;
  }

  async findRolesByCode(codes: string[]): Promise<Role[]> {
    const rolesIds = await this.rolesRepository.findRolesByCodes(codes);
    const missingCodes = codes.filter(
      (code) => !rolesIds.some((p) => p.code === code),
    );
    if (missingCodes.length)
      throw new NotFoundException(
        `Roles no encontradas: ${missingCodes.join(', ')}`,
      );

    const inactiveCodes = rolesIds.filter((r) => !r.is_active).map((r) => r.code);
    if (inactiveCodes.length)
      throw new BadRequestException(
        `No se pueden asignar roles inactivos: ${inactiveCodes.join(', ')}`,
      );

    return rolesIds;
  }

  async findUserByUuid(uuid: string): Promise<User> {
    const user = await this.usersRepository.findByUuid(uuid);

    if (!user) {
      throw new NotFoundException(
        `El usuario con uuid ${uuid} no se encontró!`,
      );
    }

    return user;
  }

  /** Búsqueda de usuario por email o nickname */
  async search(
    email?: string,
    username?: string,
  ): Promise<SuccessResponseDto<User[]>> {
    const response = await this.usersRepository.search(email, username);

    return new SuccessResponseDto(true, 'Respuesta Obtenida!', response);
  }
}
