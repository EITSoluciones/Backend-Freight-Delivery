import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { User } from '../../users/entities/user.entity';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { UsersRepository } from 'src/users/repositories/users.repository';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly configService: ConfigService,
  ) {
    const secret = 's3cr3tjwt2025';
    if (!secret) {
      throw new Error('JWT_SECRET is not defined in environment variables');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload): Promise<User> {
    const { uuid } = payload;
    const user = await this.usersRepository.findByUuidWithPermissions(uuid);

    if (!user) {
      throw new UnauthorizedException('Token ni válido!');
    }

    if (!user.is_active)
      throw new UnauthorizedException(
        'Usuario es inactivo, comunicarse con Administrador!',
      );

    if (!user.roles.length)
      throw new UnauthorizedException(
        'El usuario no tiene roles asignados. Consulte con el Administrador.',
      );
    const hasInactiveRole = user.roles.some((r) => !r.is_active);
    if (hasInactiveRole)
      throw new UnauthorizedException(
        'El usuario tiene roles inactivos asignados. Consulte con el Administrador.',
      );

    return user;
  }
}
