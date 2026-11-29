import { Navigate, type RouteObject } from 'react-router';
import { CadastroPage } from '../pages/CadastroPage';
import { ComunicacoesPage } from '../pages/ComunicacoesPage';
import { LoginPage } from '../pages/LoginPage';
import { ProcessoPage } from '../pages/ProcessoPage';

export const rotas: RouteObject[] = [
  { path: '/', element: <Navigate to="/comunicacoes" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/cadastro', element: <CadastroPage /> },
  { path: '/comunicacoes', element: <ComunicacoesPage /> },
  { path: '/processos/:numero', element: <ProcessoPage /> },
  { path: '*', element: <Navigate to="/comunicacoes" replace /> },
];
