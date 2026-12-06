// Formatação e validação de campos de formulário

export function somenteDigitos(valor: unknown): string {
  return String(valor ?? '').replace(/\D/g, '');
}

// "81991111111" -> "(81) 99111-1111" (vai formatando enquanto a pessoa digita)
export function formatarTelefone(valor: unknown): string {
  const n = somenteDigitos(valor).slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
}

export function telefoneValido(valor: unknown): boolean {
  const digitos = somenteDigitos(valor);
  return digitos.length === 10 || digitos.length === 11;
}

export function emailValido(valor: unknown): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(valor ?? '').trim());
}

// "12345678900" -> "123.456.789-00" (vai formatando enquanto a pessoa digita)
export function formatarCpf(valor: unknown): string {
  const n = somenteDigitos(valor).slice(0, 11);
  return n
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

export function cpfValido(valor: unknown): boolean {
  return somenteDigitos(valor).length === 11;
}

// "12345678000190" -> "12.345.678/0001-90" (vai formatando enquanto a pessoa digita)
export function formatarCnpj(valor: unknown): string {
  const n = somenteDigitos(valor).slice(0, 14);
  return n
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export function cnpjValido(valor: unknown): boolean {
  return somenteDigitos(valor).length === 14;
}

// ---------- Datas digitadas (o celular não tem <input type="date">) ----------

// "16102026" -> "16/10/2026" (vai formatando enquanto a pessoa digita)
export function formatarDataDigitada(valor: unknown): string {
  const n = somenteDigitos(valor).slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}

// "16/10/2026" -> "2026-10-16" ("" se a data não existir)
export function dataBrParaISO(valor: string): string {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!partes) return '';
  const [, dia, mes, ano] = partes;
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
  const valida =
    data.getFullYear() === Number(ano) && data.getMonth() === Number(mes) - 1 && data.getDate() === Number(dia);
  return valida ? `${ano}-${mes}-${dia}` : '';
}

// "2026-10-16" -> "16/10/2026"
export function isoParaDataBr(valor: string | null | undefined): string {
  if (!valor || !/^\d{4}-\d{2}-\d{2}/.test(valor)) return '';
  const [ano, mes, dia] = valor.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}
