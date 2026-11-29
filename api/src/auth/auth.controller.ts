import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErroResponse, exemploErro } from '../comum/erro.response';
import { AuthService, UsuarioCriado } from './auth.service';
import { CadastroDto } from './dto/cadastro.dto';
import { LoginDto, LoginResponse } from './dto/login.dto';
import { Public } from './public.decorator';

@ApiTags('Autenticação')
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('cadastro')
  @ApiOperation({
    summary: 'Cadastrar usuário',
    description:
      'Cria um usuário com nome, e-mail e senha. A senha é guardada com hash bcrypt e nunca é devolvida.',
  })
  @ApiCreatedResponse({ description: 'Usuário criado.', type: UsuarioCriado })
  @ApiBadRequestResponse({
    description: 'Dados inválidos ou campos desconhecidos no corpo.',
    type: ErroResponse,
    example: exemploErro(400, 'Bad Request', [
      'A senha deve ter no mínimo 8 caracteres.',
    ]),
  })
  @ApiConflictResponse({
    description: 'E-mail já cadastrado.',
    type: ErroResponse,
    example: exemploErro(409, 'Conflict', 'E-mail já cadastrado.'),
  })
  cadastrar(@Body() dto: CadastroDto): Promise<UsuarioCriado> {
    return this.auth.cadastrar(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Entrar',
    description:
      'Valida e-mail e senha e devolve um JWT para as rotas protegidas. ' +
      'O token expira conforme JWT_EXPIRES_IN (padrão 8h); depois disso, as rotas protegidas respondem 401 e é preciso entrar de novo.',
  })
  @ApiOkResponse({ description: 'Login realizado.', type: LoginResponse })
  @ApiBadRequestResponse({
    description: 'Dados inválidos ou campos desconhecidos no corpo.',
    type: ErroResponse,
    example: exemploErro(400, 'Bad Request', ['Informe um e-mail válido.']),
  })
  @ApiUnauthorizedResponse({
    description: 'E-mail ou senha incorretos.',
    type: ErroResponse,
    example: exemploErro(401, 'Unauthorized', 'E-mail ou senha incorretos.'),
  })
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.auth.login(dto);
  }
}
