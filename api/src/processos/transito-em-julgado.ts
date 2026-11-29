const EXPRESSAO = 'transitou em julgado';

export function contemTransitoEmJulgado(texto: string): boolean {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .includes(EXPRESSAO);
}
