import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CadastroDto } from './dto/cadastro.dto';
import { LoginDto, LoginResponse } from './dto/login.dto';
import { JwtPayload } from './jwt-payload';

export const BCRYPT_COST = 12;

const HASH_FICTICIO = bcrypt.hashSync('senha-ficticia-para-tempo-constante', 4);

export class UsuarioCriado {
  @ApiProperty({
    description: 'Identificador do usuário (UUID).',
    format: 'uuid',
    example: '3f2b8c1e-5d4a-4e7b-9c1a-2b6d8e0f1a23',
  })
  id!: string;

  @ApiProperty({ description: 'Nome completo.', example: 'Maria Silva' })
  nome!: string;

  @ApiProperty({
    description: 'E-mail normalizado.',
    format: 'email',
    example: 'maria.silva@example.com',
  })
  email!: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async cadastrar(dto: CadastroDto): Promise<UsuarioCriado> {
    const senhaHash = await bcrypt.hash(dto.senha, BCRYPT_COST);
    try {
      return await this.prisma.usuario.create({
        data: { nome: dto.nome, email: dto.email, senhaHash },
        select: { id: true, nome: true, email: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('E-mail já cadastrado.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { email: dto.email },
      select: { id: true, nome: true, email: true, senhaHash: true },
    });

    const senhaConfere = await bcrypt.compare(
      dto.senha,
      usuario?.senhaHash ?? HASH_FICTICIO,
    );
    if (!usuario || !senhaConfere) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    const payload: JwtPayload = {
      sub: usuario.id,
      email: usuario.email,
      nome: usuario.nome,
    };
    return { accessToken: await this.jwt.signAsync(payload) };
  }
}
