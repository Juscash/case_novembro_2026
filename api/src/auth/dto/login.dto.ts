import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { normalizarEmail, SENHA_MAX } from './cadastro.dto';

export class LoginDto {
  @ApiProperty({
    description: 'E-mail cadastrado (sem diferenciar caixa).',
    example: 'maria.silva@example.com',
    format: 'email',
    maxLength: 254,
  })
  @Transform(normalizarEmail)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'Informe um e-mail válido.' })
  email!: string;

  @ApiProperty({
    description: 'Senha do usuário.',
    example: 'senhaSegura123',
    format: 'password',
    maxLength: SENHA_MAX,
  })
  @IsString({ message: 'Informe a senha.' })
  @IsNotEmpty({ message: 'Informe a senha.' })
  @MaxLength(SENHA_MAX, { message: 'Informe a senha.' })
  senha!: string;
}

export class LoginResponse {
  @ApiProperty({
    description:
      'JWT a enviar no cabeçalho `Authorization: Bearer <token>` das rotas protegidas.',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken!: string;
}
