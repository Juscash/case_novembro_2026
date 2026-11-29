import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export const SENHA_MIN = 8;
export const SENHA_MAX = 72;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizarEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CadastroDto {
  @ApiProperty({
    description: 'Nome completo (os espaços nas pontas são removidos).',
    example: 'Maria Silva',
    minLength: 1,
    maxLength: 120,
  })
  @Transform(trim)
  @IsString({ message: 'Informe o nome completo.' })
  @MinLength(1, { message: 'Informe o nome completo.' })
  @MaxLength(120, { message: 'O nome deve ter no máximo 120 caracteres.' })
  nome!: string;

  @ApiProperty({
    description:
      'E-mail único, normalizado para minúsculas e sem espaços nas pontas.',
    example: 'maria.silva@example.com',
    format: 'email',
    maxLength: 254,
  })
  @Transform(normalizarEmail)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'Informe um e-mail válido.' })
  email!: string;

  @ApiProperty({
    description: `Senha com ${SENHA_MIN} a ${SENHA_MAX} caracteres.`,
    example: 'senhaSegura123',
    format: 'password',
    minLength: SENHA_MIN,
    maxLength: SENHA_MAX,
  })
  @IsString({ message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MinLength(SENHA_MIN, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(SENHA_MAX, {
    message: `A senha deve ter no máximo ${SENHA_MAX} caracteres.`,
  })
  senha!: string;
}

export { normalizarEmail };
