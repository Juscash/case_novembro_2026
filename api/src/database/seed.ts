import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prepararImportacao, ResultadoImportacao } from './importacao';

async function lerJson(caminho: string): Promise<unknown> {
  return JSON.parse(await readFile(caminho, 'utf-8')) as unknown;
}

export async function gravarImportacao(
  prisma: PrismaClient,
  dados: ResultadoImportacao,
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      for (const t of dados.tribunais) {
        await tx.tribunal.upsert({
          where: { sigla: t.sigla },
          create: t,
          update: { nome: t.nome },
        });
      }

      for (const p of dados.processos) {
        await tx.processo.upsert({
          where: { numero: p.numero },
          create: p,
          update: {
            numeroMascara: p.numeroMascara,
            classe: p.classe,
            siglaTribunal: p.siglaTribunal,
          },
        });
      }

      await tx.comunicacao.createMany({
        data: dados.comunicacoes.map((c) => ({
          id: c.id,
          dataDisponibilizacao: c.dataDisponibilizacao,
          tipoComunicacao: c.tipoComunicacao,
          nomeOrgao: c.nomeOrgao,
          texto: c.texto,
          meio: c.meio,
          meioCompleto: c.meioCompleto,
          processoNumero: c.processoNumero,
          siglaTribunal: c.siglaTribunal,
        })),
        skipDuplicates: true,
      });

      await tx.destinatario.createMany({
        data: dados.comunicacoes.flatMap((c) =>
          c.destinatarios.map((d) => ({ ...d, comunicacaoId: c.id })),
        ),
        skipDuplicates: true,
      });

      await tx.destinatarioAdvogado.createMany({
        data: dados.comunicacoes.flatMap((c) =>
          c.advogados.map((a) => ({ ...a, comunicacaoId: c.id })),
        ),
        skipDuplicates: true,
      });
    },
    { timeout: 60_000 },
  );
}

async function main(): Promise<void> {
  const dir = resolve(process.env.SEED_DATA_DIR ?? '../dados');
  const dados = prepararImportacao(
    await lerJson(resolve(dir, 'tribunais.json')),
    await lerJson(resolve(dir, 'comunicacoes.json')),
  );

  const prisma = new PrismaClient();
  try {
    await gravarImportacao(prisma, dados);
    const [tribunais, processos, comunicacoes] = await Promise.all([
      prisma.tribunal.count(),
      prisma.processo.count(),
      prisma.comunicacao.count(),
    ]);
    console.log(
      `[seed] lidos: ${dados.tribunais.length} tribunais, ${dados.processos.length} processos, ${dados.comunicacoes.length} comunicações válidas`,
    );
    console.log(
      `[seed] no banco: ${tribunais} tribunais, ${processos} processos, ${comunicacoes} comunicações`,
    );
    if (dados.rejeitados.length > 0) {
      console.warn(
        `[seed] ${dados.rejeitados.length} registro(s) rejeitado(s):`,
      );
      for (const r of dados.rejeitados) {
        console.warn(`  - ${r.origem} ${r.id}: ${r.motivo}`);
      }
    } else {
      console.log('[seed] nenhum registro rejeitado');
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(
      '[seed] falhou:',
      error instanceof Error ? error.message : error,
    );
    process.exit(1);
  });
}
