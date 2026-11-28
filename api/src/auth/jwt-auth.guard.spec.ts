import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  extrairBearer,
  JwtAuthGuard,
  RequestAutenticada,
} from './jwt-auth.guard';

const SECRET = 'segredo-de-teste-com-pelo-menos-32-caracteres';

function contexto(
  authorization?: string,
  isPublic = false,
): { ctx: ExecutionContext; req: RequestAutenticada; reflector: Reflector } {
  const req = { headers: { authorization } } as RequestAutenticada;
  const reflector = new Reflector();
  jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(isPublic);
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { ctx, req, reflector };
}

describe('extrairBearer', () => {
  it.each([
    ['Bearer abc', 'abc'],
    ['bearer abc', 'abc'],
    ['  Bearer   abc  ', 'abc'],
  ])('extrai o token de %p', (header, esperado) => {
    expect(extrairBearer(header)).toBe(esperado);
  });

  it.each([undefined, '', 'Bearer', 'Basic abc', 'Bearer a b', 'abc'])(
    'retorna null para %p',
    (header) => {
      expect(extrairBearer(header)).toBeNull();
    },
  );
});

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({
    secret: SECRET,
    signOptions: { algorithm: 'HS256', expiresIn: '1h' },
    verifyOptions: { algorithms: ['HS256'] },
  });

  it('libera rotas @Public sem token', async () => {
    const { ctx, reflector } = contexto(undefined, true);
    await expect(
      new JwtAuthGuard(jwt, reflector).canActivate(ctx),
    ).resolves.toBe(true);
  });

  it('recusa com 401 quando não há token', async () => {
    const { ctx, reflector } = contexto();
    await expect(
      new JwtAuthGuard(jwt, reflector).canActivate(ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa com 401 token assinado com outro segredo', async () => {
    const forjado = await new JwtService({
      secret: 'outro-segredo-qualquer-com-32-chars!!',
    }).signAsync({ sub: 'x' });
    const { ctx, reflector } = contexto(`Bearer ${forjado}`);
    await expect(
      new JwtAuthGuard(jwt, reflector).canActivate(ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa com 401 token expirado', async () => {
    const expirado = await jwt.signAsync(
      { sub: 'u1', email: 'a@b.com', nome: 'A' },
      { expiresIn: -10 },
    );
    const { ctx, reflector } = contexto(`Bearer ${expirado}`);
    await expect(
      new JwtAuthGuard(jwt, reflector).canActivate(ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('aceita token válido e anexa o usuário à requisição', async () => {
    const token = await jwt.signAsync({
      sub: 'u1',
      email: 'a@b.com',
      nome: 'Ana',
    });
    const { ctx, req, reflector } = contexto(`Bearer ${token}`);
    await expect(
      new JwtAuthGuard(jwt, reflector).canActivate(ctx),
    ).resolves.toBe(true);
    expect(req.usuario).toEqual({ id: 'u1', email: 'a@b.com', nome: 'Ana' });
  });
});
