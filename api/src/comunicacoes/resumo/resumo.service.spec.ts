import Anthropic from '@anthropic-ai/sdk';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import type { PrismaService } from '../../prisma/prisma.service';
import { resumoExtrativo } from './resumo-extrativo';
import { ResumoService } from './resumo.service';

const TEXTO =
  'Intimação da parte autora. Fica a parte autora intimada a se manifestar sobre o laudo no prazo de 15 dias. ' +
  'Publique-se. Cumpra-se. Intimem-se.';

function criar(chave: string, texto: string | null = TEXTO) {
  const prisma = {
    comunicacao: {
      findUnique: jest
        .fn()
        .mockResolvedValue(texto === null ? null : { texto }),
    },
  } as unknown as PrismaService;
  const config = new ConfigService<Env, true>({
    ANTHROPIC_API_KEY: chave,
    RESUMO_MODELO: 'claude-opus-5-5',
  });
  const service = new ResumoService(prisma, config);
  return { service, prisma };
}

function mockarCriacao(service: ResumoService) {
  const cliente = (service as unknown as { cliente?: Anthropic }).cliente;
  if (!cliente) throw new Error('cliente não criado');
  return jest.spyOn(cliente.beta.messages, 'create');
}

describe('ResumoService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sem chave, devolve o resumo extrativo sem chamar a IA', async () => {
    const { service } = criar('');
    await expect(service.resumir(7)).resolves.toEqual({
      comunicacaoId: 7,
      resumo: resumoExtrativo(TEXTO),
      estrategia: 'extrativo',
    });
  });

  it('comunicação inexistente: 404', async () => {
    const { service } = criar('', null);
    await expect(service.resumir(7)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('com chave, usa o Claude com o texto como dado, fallback de recusa e effort baixo', async () => {
    const { service } = criar('chave-de-teste');
    const criacao = mockarCriacao(service).mockResolvedValue({
      stop_reason: 'end_turn',
      content: [
        {
          type: 'text',
          text: ' A autora deve se manifestar sobre o laudo em 15 dias. ',
        },
      ],
    } as never);

    await expect(service.resumir(7)).resolves.toEqual({
      comunicacaoId: 7,
      resumo: 'A autora deve se manifestar sobre o laudo em 15 dias.',
      estrategia: 'ia',
    });
    const parametros = criacao.mock.calls[0][0] as unknown as Record<
      string,
      unknown
    >;
    expect(parametros).toMatchObject({
      model: 'claude-opus-5-5',
      fallbacks: 'default',
      betas: ['server-side-fallback-2026-07-01'],
      output_config: { effort: 'low' },
      messages: [
        { role: 'user', content: `<comunicacao>\n${TEXTO}\n</comunicacao>` },
      ],
    });
  });

  it.each([
    ['recusa', { stop_reason: 'refusal', content: [] }],
    [
      'resposta cortada',
      {
        stop_reason: 'max_tokens',
        content: [{ type: 'text', text: 'parcial' }],
      },
    ],
    [
      'texto vazio',
      { stop_reason: 'end_turn', content: [{ type: 'text', text: '  ' }] },
    ],
  ])('com chave e %s, cai no extrativo', async (_caso, resposta) => {
    const { service } = criar('chave-de-teste');
    mockarCriacao(service).mockResolvedValue(resposta as never);
    await expect(service.resumir(7)).resolves.toMatchObject({
      estrategia: 'extrativo',
    });
  });

  it('com chave e erro da API, cai no extrativo sem expor o erro', async () => {
    const { service } = criar('chave-de-teste');
    mockarCriacao(service).mockRejectedValue(
      new Anthropic.APIConnectionError({ message: 'sem rede' }),
    );
    await expect(service.resumir(7)).resolves.toEqual({
      comunicacaoId: 7,
      resumo: resumoExtrativo(TEXTO),
      estrategia: 'extrativo',
    });
  });
});
