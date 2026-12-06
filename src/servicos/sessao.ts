// Sessão salva no aparelho (SecureStore no celular, localStorage no navegador),
// para não precisar entrar de novo toda vez que o app abre. O token vale 8 horas.

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { tokenExpirado, type Usuario } from './autenticacao';

const CHAVE_SESSAO = 'consultaFacil.sessao';

type ArmazenamentoWeb = {
  getItem: (chave: string) => string | null;
  setItem: (chave: string, valor: string) => void;
  removeItem: (chave: string) => void;
};

function armazenamentoWeb(): ArmazenamentoWeb | null {
  return (globalThis as { localStorage?: ArmazenamentoWeb }).localStorage ?? null;
}

async function definir(chave: string, valor: string): Promise<void> {
  if (Platform.OS === 'web') {
    armazenamentoWeb()?.setItem(chave, valor);
    return;
  }
  await SecureStore.setItemAsync(chave, valor);
}

async function obter(chave: string): Promise<string | null> {
  if (Platform.OS === 'web') return armazenamentoWeb()?.getItem(chave) ?? null;
  return SecureStore.getItemAsync(chave);
}

async function remover(chave: string): Promise<void> {
  if (Platform.OS === 'web') {
    armazenamentoWeb()?.removeItem(chave);
    return;
  }
  await SecureStore.deleteItemAsync(chave);
}

export async function salvarSessao(usuario: Usuario): Promise<void> {
  try {
    await definir(CHAVE_SESSAO, JSON.stringify(usuario));
  } catch {
    // sem armazenamento: a sessão vale só enquanto o app estiver aberto
  }
}

// Devolve a sessão salva, ou null se não houver ou se o token já venceu
export async function lerSessao(): Promise<Usuario | null> {
  try {
    const texto = await obter(CHAVE_SESSAO);
    if (!texto) return null;
    const usuario = JSON.parse(texto) as Usuario;
    if (!usuario?.perfil || !usuario.token || tokenExpirado(usuario.token)) {
      await remover(CHAVE_SESSAO);
      return null;
    }
    return usuario;
  } catch {
    return null;
  }
}

export async function limparSessao(): Promise<void> {
  try {
    await remover(CHAVE_SESSAO);
  } catch {
    // nada a fazer
  }
}
