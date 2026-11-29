import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { RESPOSTAS_VAZIAS, type RespostasTriagem } from './opcoes';

const PREFIXO = 'consultaFacil.triagem.rascunho';

function chave(idPaciente: number): string {
  return `${PREFIXO}.${idPaciente}`;
}

function normalizarRascunho(dados: Partial<RespostasTriagem>): RespostasTriagem {
  const sintomas = Array.isArray(dados.sintomas)
    ? dados.sintomas.filter((item): item is string => typeof item === 'string')
    : [];

  const intensidade =
    typeof dados.intensidade === 'number' && Number.isInteger(dados.intensidade)
      ? dados.intensidade
      : null;

  return {
    ...RESPOSTAS_VAZIAS,
    sintomas,
    localizacao: typeof dados.localizacao === 'string' ? dados.localizacao : '',
    duracao: typeof dados.duracao === 'string' ? dados.duracao : '',
    intensidade,
    observacoes: typeof dados.observacoes === 'string' ? dados.observacoes : '',
    idadeManual: typeof dados.idadeManual === 'string' ? dados.idadeManual : '',
  };
}

export async function lerRascunho(idPaciente: number): Promise<RespostasTriagem | null> {
  if (Platform.OS === 'web') return null;

  try {
    const bruto = await SecureStore.getItemAsync(chave(idPaciente));
    if (!bruto) return null;
    return normalizarRascunho(JSON.parse(bruto) as Partial<RespostasTriagem>);
  } catch {
    return null;
  }
}

export async function salvarRascunho(
  idPaciente: number,
  respostas: RespostasTriagem,
): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    await SecureStore.setItemAsync(chave(idPaciente), JSON.stringify(respostas));
  } catch {
    return;
  }
}

export async function limparRascunho(idPaciente: number): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    await SecureStore.deleteItemAsync(chave(idPaciente));
  } catch {
    return;
  }
}
