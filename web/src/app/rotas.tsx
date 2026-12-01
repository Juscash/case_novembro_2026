import { Navigate, type RouteObject } from 'react-router';
import { AppShell } from '../components/layout/AppShell';
import { CadastroPage } from '../pages/CadastroPage';
import { ComunicacoesPage } from '../pages/ComunicacoesPage';
import { LoginPage } from '../pages/LoginPage';
import { ProcessoPage } from '../pages/ProcessoPage';
import { RotaProtegida, RotaPublica } from './sessao/guardas';

export const rotas: RouteObject[] = [
  {
    element: <RotaPublica />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/cadastro', element: <CadastroPage /> },
    ],
  },
  {
    element: <RotaProtegida />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/comunicacoes', element: <ComunicacoesPage /> },
          { path: '/processos/:numero', element: <ProcessoPage /> },
        ],
      },
    ],
  },
  { path: '/', element: <Navigate to="/comunicacoes" replace /> },
  { path: '*', element: <Navigate to="/comunicacoes" replace /> },
];
