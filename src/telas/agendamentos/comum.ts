export function textoParam(valor: string | string[] | undefined): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  if (typeof texto !== 'string') return null;
  const limpo = texto.trim();
  return limpo ? limpo : null;
}

export function numeroPositivo(valor: string | string[] | undefined): number | null {
  const texto = textoParam(valor);
  if (!texto) return null;
  const numero = Number(texto);
  if (!Number.isInteger(numero) || numero <= 0) return null;
  return numero;
}

export function mensagemDeFalha(falha: unknown, padrao: string): string {
  if (falha instanceof Error && falha.message.trim()) return falha.message;
  return padrao;
}
