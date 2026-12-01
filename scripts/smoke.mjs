#!/usr/bin/env node
// Smoke test de ponta a ponta contra um ambiente publicado (ou local).
// Uso: node scripts/smoke.mjs <API_URL> [WEB_URL] [relatorio.json]
//   ex.: node scripts/smoke.mjs https://juscash-api.onrender.com https://juscash-web.onrender.com
// Sem dependências (Node 20+). Cria um usuário descartável (smoke-<timestamp>@exemplo.com).

import { writeFileSync } from 'node:fs';

const [apiArg, webArg, relatorio] = process.argv.slice(2);
if (!apiArg) {
  console.error('Uso: node scripts/smoke.mjs <API_URL> [WEB_URL] [relatorio.json]');
  process.exit(2);
}
const API = apiArg.replace(/\/+$/, '');
const WEB = webArg?.replace(/\/+$/, '');
const resultados = [];

async function chamar(metodo, caminho, { token, corpo, origem } = {}) {
  const cabecalhos = { Accept: 'application/json' };
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  if (origem) cabecalhos.Origin = origem;
  const inicio = performance.now();
  const resposta = await fetch(API + caminho, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(90_000), // planos gratuitos acordam devagar
  });
  const texto = await resposta.text();
  let json;
  try {
    json = texto ? JSON.parse(texto) : undefined;
  } catch {
    json = undefined;
  }
  return { status: resposta.status, json, cabecalhos: resposta.headers, ms: Math.round(performance.now() - inicio) };
}

async function caso(nome, fn) {
  try {
    const detalhe = await fn();
    resultados.push({ caso: nome, ok: true, detalhe: detalhe ?? '' });
    console.log(`✔ ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
  } catch (erro) {
    resultados.push({ caso: nome, ok: false, detalhe: erro.message });
    console.log(`✘ ${nome} — ${erro.message}`);
  }
}

function esperar(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

const email = `smoke-${Date.now()}@exemplo.com`;
const senha = 'senha-do-smoke-123';
let token;
let primeira;

if (WEB) {
  await caso('front: / responde o app', async () => {
    const r = await fetch(WEB + '/', { signal: AbortSignal.timeout(90_000) });
    const html = await r.text();
    esperar(r.status === 200 && html.includes('id="root"'), `status ${r.status}, sem #root`);
  });
  await caso('front: /comunicacoes (rota do SPA) responde o app', async () => {
    const r = await fetch(WEB + '/comunicacoes', { signal: AbortSignal.timeout(90_000) });
    const html = await r.text();
    esperar(r.status === 200 && html.includes('id="root"'), `status ${r.status}`);
  });
}

await caso('POST /auth/cadastro → 201', async () => {
  const r = await chamar('POST', '/auth/cadastro', { corpo: { nome: 'Smoke Test', email, senha } });
  esperar(r.status === 201, `status ${r.status}`);
  return `${r.ms} ms`;
});
await caso('POST /auth/cadastro repetido → 409', async () => {
  const r = await chamar('POST', '/auth/cadastro', { corpo: { nome: 'Smoke Test', email, senha } });
  esperar(r.status === 409, `status ${r.status}`);
});
await caso('POST /auth/cadastro senha curta → 400', async () => {
  const r = await chamar('POST', '/auth/cadastro', { corpo: { nome: 'X', email: `x-${email}`, senha: '123' } });
  esperar(r.status === 400, `status ${r.status}`);
});
await caso('POST /auth/login → 200 com accessToken', async () => {
  const r = await chamar('POST', '/auth/login', { corpo: { email, senha } });
  esperar(r.status === 200 && typeof r.json?.accessToken === 'string', `status ${r.status}`);
  token = r.json.accessToken;
});
await caso('POST /auth/login senha errada → 401', async () => {
  const r = await chamar('POST', '/auth/login', { corpo: { email, senha: 'errada-123456' } });
  esperar(r.status === 401, `status ${r.status}`);
});
await caso('GET /tribunais sem token → 401', async () => {
  const r = await chamar('GET', '/tribunais');
  esperar(r.status === 401, `status ${r.status}`);
});
await caso('GET /tribunais → lista', async () => {
  const r = await chamar('GET', '/tribunais', { token });
  esperar(r.status === 200 && Array.isArray(r.json) && r.json.length > 0, `status ${r.status}`);
  return `${r.json.length} tribunais`;
});
await caso('GET /comunicacoes → página 1 com 10 itens, do mais recente', async () => {
  const r = await chamar('GET', '/comunicacoes', { token });
  esperar(r.status === 200 && Array.isArray(r.json?.items), `status ${r.status}`);
  const { items, page, pageSize, total, totalPages } = r.json;
  esperar(page === 1 && pageSize === 10 && items.length > 0 && total > 0 && totalPages > 0, 'envelope inesperado');
  const datas = items.map((i) => i.dataDisponibilizacao);
  esperar(datas.every((d, i) => i === 0 || datas[i - 1] >= d), 'ordem não decrescente');
  primeira = items[0];
  return `${total} comunicações, ${r.ms} ms`;
});
await caso('GET /comunicacoes com filtros (tribunal + período + número)', async () => {
  esperar(primeira, 'sem comunicação de referência');
  const q = new URLSearchParams({
    tribunal: primeira.siglaTribunal,
    dataInicio: primeira.dataDisponibilizacao,
    dataFim: primeira.dataDisponibilizacao,
    numeroProcesso: primeira.processo.numeroMascara,
  });
  const r = await chamar('GET', `/comunicacoes?${q}`, { token });
  esperar(r.status === 200 && r.json.items.some((i) => i.id === primeira.id), `status ${r.status} ou item ausente`);
  esperar(r.json.items.every((i) => i.siglaTribunal === primeira.siglaTribunal), 'filtro de tribunal ignorado');
});
await caso('GET /comunicacoes parâmetro inválido → 400', async () => {
  const r = await chamar('GET', '/comunicacoes?pageSize=999', { token });
  esperar(r.status === 400, `status ${r.status}`);
});
await caso('GET /processos/:numero → detalhe com movimentações', async () => {
  const r = await chamar('GET', `/processos/${encodeURIComponent(primeira.processo.numeroMascara)}`, { token });
  esperar(r.status === 200 && Array.isArray(r.json?.movimentacoes?.items), `status ${r.status}`);
  return `${r.json.totalMovimentacoes} movimentações`;
});
await caso('GET /processos inexistente → 404', async () => {
  const r = await chamar('GET', '/processos/0000000-00.0000.0.00.0000', { token });
  esperar(r.status === 404 || r.status === 400, `status ${r.status}`);
  return `status ${r.status}`;
});
await caso('POST /comunicacoes/:id/resumo → resumo (bônus)', async () => {
  const r = await chamar('POST', `/comunicacoes/${primeira.id}/resumo`, { token });
  esperar(r.status === 200 && typeof r.json?.resumo === 'string' && r.json.resumo.length > 0, `status ${r.status}`);
  return `estratégia ${r.json.estrategia}, ${r.ms} ms`;
});
if (WEB) {
  await caso('CORS: a API aceita a origem do front', async () => {
    const r = await chamar('GET', '/tribunais', { token, origem: new URL(WEB).origin });
    const permitido = r.cabecalhos.get('access-control-allow-origin');
    esperar(permitido === new URL(WEB).origin || permitido === '*', `allow-origin: ${permitido}`);
  });
}

const falhas = resultados.filter((r) => !r.ok).length;
console.log(`\n${resultados.length - falhas}/${resultados.length} casos ok`);
if (relatorio) {
  writeFileSync(
    relatorio,
    JSON.stringify({ quando: new Date().toISOString(), api: API, web: WEB ?? null, resultados }, null, 2) + '\n',
  );
}
process.exit(falhas ? 1 : 0);
