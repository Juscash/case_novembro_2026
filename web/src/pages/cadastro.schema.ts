import { z } from 'zod';

export const MENSAGENS_CADASTRO = {
  nomeVazio: 'Informe o nome completo.',
  nomeLongo: 'O nome deve ter no máximo 120 caracteres.',
  emailInvalido: 'Informe um e-mail válido.',
  senhaCurta: 'A senha deve ter no mínimo 8 caracteres.',
  senhaLonga: 'A senha deve ter no máximo 72 caracteres.',
  senhasDiferentes: 'As senhas não coincidem.',
  emailDuplicado: 'E-mail já cadastrado.',
} as const;

export const esquemaCadastro = z
  .object({
    nome: z
      .string()
      .trim()
      .min(1, MENSAGENS_CADASTRO.nomeVazio)
      .max(120, MENSAGENS_CADASTRO.nomeLongo),
    email: z
      .string()
      .trim()
      .max(254, MENSAGENS_CADASTRO.emailInvalido)
      .pipe(z.email(MENSAGENS_CADASTRO.emailInvalido)),
    senha: z
      .string()
      .min(8, MENSAGENS_CADASTRO.senhaCurta)
      .max(72, MENSAGENS_CADASTRO.senhaLonga),
    confirmacao: z.string(),
  })
  .refine((dados) => dados.senha === dados.confirmacao, {
    message: MENSAGENS_CADASTRO.senhasDiferentes,
    path: ['confirmacao'],
  });

export type EntradaCadastro = z.input<typeof esquemaCadastro>;
export type DadosCadastro = z.output<typeof esquemaCadastro>;
