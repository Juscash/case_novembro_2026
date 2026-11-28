export interface TribunalFonte {
  sigla: string;
  nome: string;
}

export interface ComunicacaoFonte {
  id: number;
  data_disponibilizacao: string;
  siglaTribunal: string;
  tipoComunicacao: string;
  nomeOrgao: string;
  texto: string;
  numero_processo: string;
  numeroprocessocommascara: string;
  nomeClasse: string;
  meio: string;
  meiocompleto: string;
  destinatarios: { nome: string; polo: string }[];
  destinatarioadvogados: {
    advogado: { nome: string; numero_oab: string; uf_oab: string };
  }[];
}

export interface ProcessoImportado {
  numero: string;
  numeroMascara: string;
  classe: string;
  siglaTribunal: string;
}

export interface ComunicacaoImportada {
  id: number;
  dataDisponibilizacao: Date;
  tipoComunicacao: string;
  nomeOrgao: string;
  texto: string;
  meio: string;
  meioCompleto: string;
  processoNumero: string;
  siglaTribunal: string;
  destinatarios: { ordem: number; nome: string; polo: string }[];
  advogados: {
    ordem: number;
    nome: string;
    numeroOab: string;
    ufOab: string;
  }[];
}

export interface Rejeicao {
  origem: 'tribunais' | 'comunicacoes';
  id: string;
  motivo: string;
}

export interface ResultadoImportacao {
  tribunais: TribunalFonte[];
  processos: ProcessoImportado[];
  comunicacoes: ComunicacaoImportada[];
  rejeitados: Rejeicao[];
}

const CNJ_MASCARA = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function parseDataIso(valor: unknown): Date | null {
  if (typeof valor !== 'string' || !DATA_ISO.test(valor)) return null;
  const data = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(data.getTime()) &&
    data.toISOString().slice(0, 10) === valor
    ? data
    : null;
}

const textoObrigatorio = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

export function mapearTribunais(fonte: unknown): {
  tribunais: TribunalFonte[];
  rejeitados: Rejeicao[];
} {
  const tribunais: TribunalFonte[] = [];
  const rejeitados: Rejeicao[] = [];
  const vistos = new Set<string>();

  if (!Array.isArray(fonte)) {
    throw new Error('tribunais.json: esperado um array de tribunais');
  }

  fonte.forEach((item: Partial<TribunalFonte>, indice) => {
    const id = textoObrigatorio(item?.sigla) ? item.sigla : `#${indice}`;
    if (!textoObrigatorio(item?.sigla) || !textoObrigatorio(item?.nome)) {
      rejeitados.push({
        origem: 'tribunais',
        id,
        motivo: 'sigla ou nome ausente',
      });
      return;
    }
    const sigla = item.sigla.trim().toUpperCase();
    if (vistos.has(sigla)) {
      rejeitados.push({ origem: 'tribunais', id, motivo: 'sigla duplicada' });
      return;
    }
    vistos.add(sigla);
    tribunais.push({ sigla, nome: item.nome.trim() });
  });

  return { tribunais, rejeitados };
}

export function mapearComunicacoes(
  fonte: unknown,
  siglasValidas: ReadonlySet<string>,
): {
  processos: ProcessoImportado[];
  comunicacoes: ComunicacaoImportada[];
  rejeitados: Rejeicao[];
} {
  const items = (fonte as { items?: unknown })?.items;
  if (!Array.isArray(items)) {
    throw new Error('comunicacoes.json: esperado objeto com array "items"');
  }

  const processos = new Map<string, ProcessoImportado>();
  const comunicacoes: ComunicacaoImportada[] = [];
  const rejeitados: Rejeicao[] = [];
  const idsVistos = new Set<number>();

  items.forEach((bruto: Partial<ComunicacaoFonte>, indice) => {
    const id = Number.isSafeInteger(bruto?.id)
      ? String(bruto.id)
      : `#${indice}`;
    const rejeitar = (motivo: string) =>
      rejeitados.push({ origem: 'comunicacoes', id, motivo });

    if (!Number.isSafeInteger(bruto?.id) || (bruto.id as number) <= 0) {
      return rejeitar('id ausente ou inválido');
    }
    const c = bruto as ComunicacaoFonte;
    if (idsVistos.has(c.id)) return rejeitar('id duplicado no arquivo');

    const data = parseDataIso(c.data_disponibilizacao);
    if (!data)
      return rejeitar('data_disponibilizacao inválida (esperado YYYY-MM-DD)');

    const sigla = textoObrigatorio(c.siglaTribunal)
      ? c.siglaTribunal.trim().toUpperCase()
      : '';
    if (!siglasValidas.has(sigla)) {
      return rejeitar(
        `siglaTribunal "${c.siglaTribunal}" não existe em tribunais.json`,
      );
    }

    const numero =
      typeof c.numero_processo === 'string' ? c.numero_processo : '';
    const mascara =
      typeof c.numeroprocessocommascara === 'string'
        ? c.numeroprocessocommascara.trim()
        : '';
    if (!/^\d{20}$/.test(numero)) {
      return rejeitar('numero_processo deve ter 20 dígitos');
    }
    if (!CNJ_MASCARA.test(mascara) || mascara.replace(/\D/g, '') !== numero) {
      return rejeitar(
        'numeroprocessocommascara não corresponde a numero_processo',
      );
    }

    for (const campo of [
      'tipoComunicacao',
      'nomeOrgao',
      'texto',
      'nomeClasse',
      'meio',
      'meiocompleto',
    ] as const) {
      if (!textoObrigatorio(c[campo]))
        return rejeitar(`campo ${campo} ausente`);
    }

    if (
      !Array.isArray(c.destinatarios) ||
      !Array.isArray(c.destinatarioadvogados)
    ) {
      return rejeitar('destinatarios/destinatarioadvogados devem ser arrays');
    }
    const destinatariosValidos = c.destinatarios.every(
      (d) => textoObrigatorio(d?.nome) && textoObrigatorio(d?.polo),
    );
    const advogadosValidos = c.destinatarioadvogados.every(
      (a) =>
        textoObrigatorio(a?.advogado?.nome) &&
        textoObrigatorio(a?.advogado?.numero_oab) &&
        textoObrigatorio(a?.advogado?.uf_oab),
    );
    if (!destinatariosValidos || !advogadosValidos) {
      return rejeitar(
        'destinatário ou advogado com campos obrigatórios ausentes',
      );
    }

    const classe = c.nomeClasse.trim();
    const existente = processos.get(numero);
    if (
      existente &&
      (existente.siglaTribunal !== sigla || existente.classe !== classe)
    ) {
      return rejeitar(
        `processo ${mascara} com tribunal/classe divergente de outra comunicação`,
      );
    }
    if (!existente) {
      processos.set(numero, {
        numero,
        numeroMascara: mascara,
        classe,
        siglaTribunal: sigla,
      });
    }

    idsVistos.add(c.id);
    comunicacoes.push({
      id: c.id,
      dataDisponibilizacao: data,
      tipoComunicacao: c.tipoComunicacao.trim(),
      nomeOrgao: c.nomeOrgao.trim(),
      texto: c.texto,
      meio: c.meio.trim(),
      meioCompleto: c.meiocompleto.trim(),
      processoNumero: numero,
      siglaTribunal: sigla,
      destinatarios: c.destinatarios.map((d, ordem) => ({
        ordem,
        nome: d.nome.trim(),
        polo: d.polo.trim(),
      })),
      advogados: c.destinatarioadvogados.map((a, ordem) => ({
        ordem,
        nome: a.advogado.nome.trim(),
        numeroOab: a.advogado.numero_oab.trim(),
        ufOab: a.advogado.uf_oab.trim().toUpperCase(),
      })),
    });
  });

  return { processos: [...processos.values()], comunicacoes, rejeitados };
}

export function prepararImportacao(
  tribunaisFonte: unknown,
  comunicacoesFonte: unknown,
): ResultadoImportacao {
  const t = mapearTribunais(tribunaisFonte);
  const c = mapearComunicacoes(
    comunicacoesFonte,
    new Set(t.tribunais.map((x) => x.sigla)),
  );
  return {
    tribunais: t.tribunais,
    processos: c.processos,
    comunicacoes: c.comunicacoes,
    rejeitados: [...t.rejeitados, ...c.rejeitados],
  };
}
