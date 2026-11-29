export const AVISO_LEGAL =
  'Esta orientação não substitui avaliação médica e não é um diagnóstico.';

export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function comAvisoLegal(texto: string | null | undefined): string {
  const base = (texto ?? '').trim();
  if (!base) return AVISO_LEGAL;

  if (normalizarTexto(base).includes('nao substitui')) return base;

  return `${base} ${AVISO_LEGAL}`;
}
