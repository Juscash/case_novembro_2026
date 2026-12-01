import { zodResolver } from '@hookform/resolvers/zod';
import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { FormAlert } from '../components/ui/FormAlert';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { ApiError, requisitar } from '../lib/api';
import {
  esquemaCadastro,
  MENSAGENS_CADASTRO,
  type DadosCadastro,
  type EntradaCadastro,
} from './cadastro.schema';

const DICA_SENHA = 'Mínimo de 8 caracteres';
const MENSAGEM_FALHA = 'Não foi possível criar a conta. Tente novamente.';

export interface EstadoContaCriada {
  contaCriada: true;
}

export function CadastroPage() {
  const navigate = useNavigate();
  const idNome = useId();
  const idEmail = useId();
  const idSenha = useId();
  const idConfirmacao = useId();
  const idMsgNome = useId();
  const idMsgEmail = useId();
  const idMsgSenha = useId();
  const idMsgConfirmacao = useId();

  const [carregando, setCarregando] = useState(false);
  const [falha, setFalha] = useState(false);
  const enviando = useRef(false);

  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    trigger,
    getFieldState,
    formState: { errors, isSubmitted },
  } = useForm<EntradaCadastro, unknown, DadosCadastro>({
    resolver: zodResolver(esquemaCadastro),
    mode: 'onTouched',
    defaultValues: { nome: '', email: '', senha: '', confirmacao: '' },
  });

  function registrar(nome: keyof EntradaCadastro, depoisDeMudar?: () => void) {
    const registro = register(nome);
    return {
      ...registro,
      onChange: async (evento: ChangeEvent<HTMLInputElement>) => {
        setFalha(false);
        await registro.onChange(evento);
        depoisDeMudar?.();
      },
    };
  }

  function revalidarConfirmacao() {
    if (getFieldState('confirmacao').isTouched || isSubmitted) {
      void trigger('confirmacao');
    }
  }

  async function criarConta(dados: DadosCadastro) {
    if (enviando.current) return;
    enviando.current = true;
    setCarregando(true);

    try {
      await requisitar('auth/cadastro', {
        method: 'POST',
        publica: true,
        corpo: { nome: dados.nome, email: dados.email, senha: dados.senha },
      });
      const estado: EstadoContaCriada = { contaCriada: true };
      void navigate('/login', { replace: true, state: estado });
    } catch (erro) {
      enviando.current = false;
      setCarregando(false);
      if (erro instanceof ApiError && erro.status === 409) {
        setError(
          'email',
          { type: 'server', message: MENSAGENS_CADASTRO.emailDuplicado },
          { shouldFocus: true },
        );
      } else {
        setFalha(true);
        setFocus('nome');
      }
    }
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    if (enviando.current) {
      evento.preventDefault();
      return;
    }
    setFalha(false);
    void handleSubmit(criarConta)(evento);
  }

  const erroNome = errors.nome?.message;
  const erroEmail = errors.email?.message;
  const erroSenha = errors.senha?.message;
  const erroConfirmacao = errors.confirmacao?.message;
  const naoCoincidem = erroConfirmacao === MENSAGENS_CADASTRO.senhasDiferentes;
  const dicaSenha = naoCoincidem ? undefined : DICA_SENHA;

  function descritoPor(mensagem: string | undefined, id: string) {
    return mensagem ? id : undefined;
  }

  return (
    <AuthLayout rotulo="Cadastro">
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <h1 className="text-center text-heading-5 font-bold text-text">
          Criar conta
        </h1>
        <p className="text-center text-body-2 text-text-soft">
          Preencha os dados para se cadastrar
        </p>

        <Field
          id={idNome}
          rotulo="Nome completo"
          erro={erroNome}
          idMensagem={idMsgNome}
        >
          <Input
            id={idNome}
            type="text"
            autoComplete="name"
            placeholder="Seu nome"
            aria-invalid={erroNome ? true : undefined}
            aria-describedby={descritoPor(erroNome, idMsgNome)}
            {...registrar('nome')}
          />
        </Field>

        <Field
          id={idEmail}
          rotulo="E-mail"
          erro={erroEmail}
          idMensagem={idMsgEmail}
        >
          <Input
            id={idEmail}
            type="text"
            inputMode="email"
            autoComplete="email"
            placeholder="seu@email.com"
            aria-invalid={erroEmail ? true : undefined}
            aria-describedby={descritoPor(erroEmail, idMsgEmail)}
            {...registrar('email')}
          />
        </Field>

        <Field
          id={idSenha}
          rotulo="Senha"
          dica={dicaSenha}
          erro={erroSenha}
          idMensagem={idMsgSenha}
        >
          <PasswordInput
            id={idSenha}
            autoComplete="new-password"
            placeholder="*******"
            aria-invalid={erroSenha || naoCoincidem ? true : undefined}
            aria-describedby={
              erroSenha || dicaSenha
                ? idMsgSenha
                : descritoPor(erroConfirmacao, idMsgConfirmacao)
            }
            {...registrar('senha', revalidarConfirmacao)}
          />
        </Field>

        <Field
          id={idConfirmacao}
          rotulo="Confirme sua senha"
          erro={erroConfirmacao}
          idMensagem={idMsgConfirmacao}
        >
          <PasswordInput
            id={idConfirmacao}
            autoComplete="new-password"
            placeholder="*******"
            aria-invalid={erroConfirmacao ? true : undefined}
            aria-describedby={descritoPor(erroConfirmacao, idMsgConfirmacao)}
            {...registrar('confirmacao')}
          />
        </Field>

        {falha && <FormAlert>{MENSAGEM_FALHA}</FormAlert>}

        <Button type="submit" carregando={carregando} className="w-full">
          Criar conta
        </Button>

        <p className="text-center text-body-2 text-text">
          Já tem conta?{' '}
          <Link
            to="/login"
            className="rounded-md text-link outline-none focus-visible:shadow-focus"
          >
            Entrar
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
