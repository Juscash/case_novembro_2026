import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { prepararImportacao } from '../src/database/importacao';
import { gravarImportacao } from '../src/database/seed';
import './env';

export default async function globalSetup(): Promise<void> {
  const prismaCli = require.resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: resolve(__dirname, '..'),
    env: process.env,
    stdio: 'ignore',
  });

  const dir = resolve(__dirname, '../../dados');
  const ler = (arquivo: string): unknown =>
    JSON.parse(readFileSync(resolve(dir, arquivo), 'utf-8'));
  const dados = prepararImportacao(
    ler('tribunais.json'),
    ler('comunicacoes.json'),
  );

  if (dados.rejeitados.length > 0) {
    const motivos = dados.rejeitados
      .map((r) => `  - ${r.origem} ${r.id}: ${r.motivo}`)
      .join('\n');

    throw new Error(
      `Importação para o banco de testes rejeitou ${dados.rejeitados.length} registro(s):\n${motivos}`,
    );
  }

  const prisma = new PrismaClient();
  try {
    await gravarImportacao(prisma, dados);
  } finally {
    await prisma.$disconnect();
  }
}
