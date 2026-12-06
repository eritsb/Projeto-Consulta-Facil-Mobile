// Dados guardados neste aparelho (a API não guarda preferências nem "notificação lida").

import AsyncStorage from '@react-native-async-storage/async-storage';

export async function lerJson<T>(chave: string, padrao: T): Promise<T> {
  try {
    const texto = await AsyncStorage.getItem(chave);
    return texto ? (JSON.parse(texto) as T) : padrao;
  } catch {
    return padrao;
  }
}

// Devolve false se não foi possível guardar (a mudança vale só enquanto o app estiver aberto)
export async function salvarJson(chave: string, valor: unknown): Promise<boolean> {
  try {
    await AsyncStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

// ---------- Notificações lidas (separadas por pessoa) ----------

export async function lerNotificacoesLidas(chave: string): Promise<Set<string>> {
  const lista = await lerJson<string[]>(chave, []);
  return new Set(Array.isArray(lista) ? lista : []);
}

export function salvarNotificacoesLidas(chave: string, ids: Set<string>) {
  return salvarJson(chave, [...ids]);
}

export const chaveLidasPaciente = (idPaciente: unknown) => `consultaFacil:notificacoesLidasPaciente:${idPaciente}`;
export const chaveLidasProfissional = (idProfissional: unknown) => `consultaFacil:notificacoesLidas:${idProfissional}`;
