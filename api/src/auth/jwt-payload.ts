export interface JwtPayload {
  sub: string;
  email: string;
  nome: string;
}

export interface UsuarioAutenticado {
  id: string;
  email: string;
  nome: string;
}
