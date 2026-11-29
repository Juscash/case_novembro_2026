import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Providers } from './Providers';
import { rotas } from './rotas';

function renderizarEm(url: string) {
  const router = createMemoryRouter(rotas, { initialEntries: [url] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

describe('rotas', () => {
  it('redireciona / para /comunicacoes', async () => {
    const router = renderizarEm('/');
    expect(
      await screen.findByRole('main', { name: 'Comunicações' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/comunicacoes');
  });

  it('redireciona rota desconhecida para /comunicacoes', async () => {
    const router = renderizarEm('/nao-existe/abc');
    expect(
      await screen.findByRole('main', { name: 'Comunicações' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/comunicacoes');
  });

  it.each([
    ['/login', 'Login'],
    ['/cadastro', 'Cadastro'],
    ['/comunicacoes', 'Comunicações'],
  ])('monta a página de %s', async (url, nome) => {
    renderizarEm(url);
    expect(await screen.findByRole('main', { name: nome })).toBeInTheDocument();
  });

  it('monta o detalhe com o número do processo da URL', async () => {
    renderizarEm('/processos/0000000-00.0000.0.00.0000');
    const pagina = await screen.findByRole('main', { name: 'Processo' });
    expect(pagina).toHaveAttribute('data-numero', '0000000-00.0000.0.00.0000');
  });
});
