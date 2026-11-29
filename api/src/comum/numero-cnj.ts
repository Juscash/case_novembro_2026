const MASCARA_CNJ = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;

export const CNJ_DIGITOS = /^\d{20}$/;

export const PADRAO_CNJ_ENTRADA = `^\\s*(${MASCARA_CNJ.source.slice(1, -1)}|${CNJ_DIGITOS.source.slice(1, -1)})\\s*$`;

export function normalizarNumeroCnj(value: unknown): unknown {
  const v = typeof value === 'string' ? value.trim() : value;
  return typeof v === 'string' && (MASCARA_CNJ.test(v) || CNJ_DIGITOS.test(v))
    ? v.replace(/\D/g, '')
    : v;
}

export function mensagemCnjInvalido(campo: string): string {
  return `${campo} deve ser um número CNJ completo, com máscara (0000000-00.0000.0.00.0000) ou com 20 dígitos.`;
}
