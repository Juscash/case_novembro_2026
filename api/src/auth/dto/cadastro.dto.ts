import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export const SENHA_MIN = 8;
export const SENHA_MAX = 72;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizarEmail = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CadastroDto {
  @Transform(trim)
  @IsString({ message: 'Informe o nome completo.' })
  @MinLength(1, { message: 'Informe o nome completo.' })
  @MaxLength(120, { message: 'O nome deve ter no máximo 120 caracteres.' })
  nome!: string;

  @Transform(normalizarEmail)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'Informe um e-mail válido.' })
  email!: string;

  @IsString({ message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MinLength(SENHA_MIN, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(SENHA_MAX, {
    message: `A senha deve ter no máximo ${SENHA_MAX} caracteres.`,
  })
  senha!: string;
}

export { normalizarEmail };
