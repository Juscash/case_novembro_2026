import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { registrarTratador401 } from '../../lib/api';
import {
  lerSessao,
  limparToken,
  salvarToken,
  validarToken,
  type Sessao,
} from '../../lib/sessao';
import { ContextoSessao, type Encerramento } from './contexto';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [sessao, setSessao] = useState<Sessao | null>(() => lerSessao());
  const [encerramento, setEncerramento] = useState<Encerramento>(null);

  const sessaoAtual = useRef(sessao);

  const encerrar = useCallback(
    (motivo: Exclude<Encerramento, null>) => {
      if (!sessaoAtual.current) return;
      sessaoAtual.current = null;
      limparToken();
      queryClient.clear();
      setEncerramento(motivo);
      setSessao(null);
    },
    [queryClient],
  );

  const entrar = useCallback((token: string) => {
    const nova = validarToken(token);
    if (!nova) throw new Error('Token de acesso inválido');
    salvarToken(token);
    sessaoAtual.current = nova;
    setEncerramento(null);
    setSessao(nova);
  }, []);

  const sair = useCallback(() => encerrar('sair'), [encerrar]);

  useEffect(
    () =>
      registrarTratador401((tokenEnviado) => {
        if (sessaoAtual.current?.token !== tokenEnviado) return;
        encerrar('expirada');
      }),
    [encerrar],
  );

  const valor = useMemo(
    () => ({ sessao, encerramento, entrar, sair }),
    [sessao, encerramento, entrar, sair],
  );

  return <ContextoSessao value={valor}>{children}</ContextoSessao>;
}
