// Chamadas à API (/api-docs) e leitura dos dados que ela devolve.
// A documentação não descreve os campos de resposta da maioria dos endpoints, por isso as funções
// "ler..." aceitam alguns nomes comuns. Ajustar um nome de campo é só mexer nelas.

import { API_URL } from './config';

// Registro cru vindo da API (os campos variam)
export type Bruto = Record<string, any>;

// Erro de resposta da API, com o código HTTP (ex.: 403 = perfil sem permissão)
export class ErroApi extends Error {
  status: number;
  constructor(mensagem: string, status: number) {
    super(mensagem);
    this.status = status;
  }
}

export async function buscar(caminho: string, token?: string | null): Promise<unknown> {
  const resposta = await fetch(`${API_URL}${caminho}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!resposta.ok) {
    throw new ErroApi(`Falha em ${caminho} (${resposta.status})`, resposta.status);
  }
  const dados = await resposta.json();
  if (__DEV__) console.debug('[API]', caminho);
  return dados;
}

// Algumas APIs devolvem a lista direto, outras dentro de { dados: [...] } etc.
export function comoLista(dados: unknown): Bruto[] {
  if (Array.isArray(dados)) return dados as Bruto[];
  const d = dados as Bruto | null | undefined;
  const lista = d?.dados ?? d?.data ?? d?.items ?? d?.resultado;
  return Array.isArray(lista) ? (lista as Bruto[]) : [];
}

export function comoObjeto(dados: unknown): Bruto {
  const d = dados as Bruto | null | undefined;
  return (d?.dados ?? d?.data ?? d ?? {}) as Bruto;
}

// "2026-10-20T00:00:00.000Z" ou "2026-10-20" -> "2026-10-20" (sem converter fuso, para não mudar o dia)
export function lerData(valor: unknown): string {
  return typeof valor === 'string' ? valor.slice(0, 10) : '';
}

// "08:00:00" -> "08:00"
export function lerHora(valor: unknown): string {
  return typeof valor === 'string' ? valor.slice(0, 5) : '';
}

export async function mensagemDoServidor(resposta: Response): Promise<string | null> {
  try {
    const corpo = await resposta.json();
    const texto = typeof corpo?.erro === 'string' ? corpo.erro.trim() : '';
    return texto && texto.length <= 200 ? texto : null;
  } catch {
    return null;
  }
}

// mensagensPorStatus: textos específicos por código de erro, ex.: { 409: 'E-mail já em uso.' }
export async function enviar(
  caminho: string,
  metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  corpo: unknown,
  token: string | null | undefined,
  mensagemErro: string,
  mensagensPorStatus: Record<number, string> = {},
): Promise<void> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: metodo,
      headers: {
        ...(corpo ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }
  if (!resposta.ok) {
    // O back end responde { erro: "..." } com mensagens em português e específicas. Em 400 e 409
    // elas são mais úteis que um texto genérico, então têm prioridade.
    const doServidor =
      resposta.status === 400 || resposta.status === 409 ? await mensagemDoServidor(resposta) : null;
    throw new Error(doServidor ?? mensagensPorStatus[resposta.status] ?? mensagemErro);
  }
}

export function semAcento(texto: unknown): string {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
