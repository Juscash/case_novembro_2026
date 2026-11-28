import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService, UsuarioCriado } from './auth.service';
import { CadastroDto } from './dto/cadastro.dto';
import { LoginDto, LoginResponse } from './dto/login.dto';
import { Public } from './public.decorator';

@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('cadastro')
  cadastrar(@Body() dto: CadastroDto): Promise<UsuarioCriado> {
    return this.auth.cadastrar(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.auth.login(dto);
  }
}
