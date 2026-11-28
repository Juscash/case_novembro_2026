import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { normalizarEmail, SENHA_MAX } from './cadastro.dto';

export class LoginDto {
  @Transform(normalizarEmail)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'Informe um e-mail válido.' })
  email!: string;

  @IsString({ message: 'Informe a senha.' })
  @IsNotEmpty({ message: 'Informe a senha.' })
  @MaxLength(SENHA_MAX, { message: 'Informe a senha.' })
  senha!: string;
}

export interface LoginResponse {
  accessToken: string;
}
