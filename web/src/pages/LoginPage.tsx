import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { FormAlert } from '../components/ui/FormAlert';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useSessao } from '../app/sessao/contexto';
import { requisitar } from '../lib/api';
import type { EstadoContaCriada } from './CadastroPage';

const MENSAGEM_ERRO_LOGIN =
  'E-mail ou senha incorretos. Verifique os dados e tente novamente.';
const MENSAGEM_CONTA_CRIADA = 'Conta criada. Entre com seu e-mail e senha.';

type EstadoLogin = Partial<EstadoContaCriada> & Record<string, unknown>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { entrar: abrirSessao } = useSessao();
  const idEmail = useId();
  const idSenha = useId();
  const idErro = useId();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const enviando = useRef(false);
  const campoEmail = useRef<HTMLInputElement>(null);
  const [contaCriada, setContaCriada] = useState(
    () => (location.state as EstadoLogin | null)?.contaCriada === true,
  );

  const { pathname, search, hash } = location;
  const state: unknown = location.state;
  useEffect(() => {
    const estado = state as EstadoLogin | null;
    if (estado?.contaCriada !== true) return;
    const resto: Record<string, unknown> = { ...estado };
    delete resto.contaCriada;
    void navigate(
      { pathname, search, hash },
      { replace: true, state: Object.keys(resto).length > 0 ? resto : null },
    );
  }, [state, pathname, search, hash, navigate]);

  useEffect(() => {
    if (erro) campoEmail.current?.focus();
  }, [erro]);

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando.current) return;
    enviando.current = true;
    setContaCriada(false);
    setErro(false);
    setCarregando(true);

    try {
      const resposta = await requisitar<{ accessToken: string }>('auth/login', {
        method: 'POST',
        publica: true,
        corpo: { email: email.trim(), senha },
      });
      if (!resposta?.accessToken) throw new Error('Resposta sem accessToken');
      abrirSessao(resposta.accessToken);
    } catch {
      enviando.current = false;
      setCarregando(false);
      setErro(true);
    }
  }

  function aoDigitar(definir: (valor: string) => void) {
    return (evento: FormEvent<HTMLInputElement>) => {
      definir(evento.currentTarget.value);
      setErro(false);
    };
  }

  const propsDeErro = {
    'aria-invalid': erro || undefined,
    'aria-describedby': erro ? idErro : undefined,
  };

  return (
    <AuthLayout rotulo="Login">
      <form
        noValidate
        onSubmit={(evento) => void entrar(evento)}
        className="flex flex-col gap-4"
      >
        <h1 className="text-center text-heading-5 font-bold text-text">
          Bem-vindo de volta
        </h1>
        <p className="text-center text-body-2 text-text-soft">
          Acesse sua conta para continuar
        </p>

        {contaCriada && (
          <FormAlert variante="sucesso">{MENSAGEM_CONTA_CRIADA}</FormAlert>
        )}

        <Field id={idEmail} rotulo="E-mail">
          <Input
            id={idEmail}
            ref={campoEmail}
            name="email"
            type="text"
            inputMode="email"
            autoComplete="email"
            placeholder="seu@email.com"
            value={email}
            onChange={aoDigitar(setEmail)}
            {...propsDeErro}
          />
        </Field>

        <Field id={idSenha} rotulo="Senha">
          <PasswordInput
            id={idSenha}
            name="senha"
            autoComplete="current-password"
            placeholder="*******"
            value={senha}
            onChange={aoDigitar(setSenha)}
            {...propsDeErro}
          />
        </Field>

        {erro && <FormAlert id={idErro}>{MENSAGEM_ERRO_LOGIN}</FormAlert>}

        <Button type="submit" carregando={carregando} className="w-full">
          Entrar
        </Button>

        <p className="text-center text-body-2 text-text">
          Não tem conta?{' '}
          <Link
            to="/cadastro"
            className="rounded-md text-link outline-none focus-visible:shadow-focus"
          >
            Cadastre-se
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
