import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PasswordInput } from './PasswordInput';

describe('PasswordInput', () => {
  it('o ref (objeto) de quem chama aponta para o <input> e continua valendo depois do olho', async () => {
    const usuario = userEvent.setup();
    const ref = createRef<HTMLInputElement>();
    render(<PasswordInput aria-label="Senha" ref={ref} />);
    const campo = screen.getByLabelText('Senha');

    expect(ref.current).toBe(campo);

    await usuario.click(campo);
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(campo).toHaveAttribute('type', 'text');
    expect(campo).toHaveFocus();
    expect(ref.current).toBe(campo);

    await usuario.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(campo).toHaveAttribute('type', 'password');
    expect(campo).toHaveFocus();
    expect(ref.current).toBe(campo);
  });

  it('o ref (função) de quem chama recebe o <input> e o olho mantém o foco', async () => {
    const usuario = userEvent.setup();
    const ref = vi.fn();
    render(<PasswordInput aria-label="Senha" ref={ref} />);
    const campo = screen.getByLabelText('Senha');

    expect(ref).toHaveBeenLastCalledWith(campo);

    await usuario.click(campo);
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(campo).toHaveFocus();
    expect(ref).toHaveBeenLastCalledWith(campo);
  });
});
