import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { apiFetch } from './api';
import { NOTIFICACOES_URL, integracaoConfigurada } from './config';
import type { Agendamento } from '../tipos/api';

export const notificacoesDisponiveis = integracaoConfigurada(NOTIFICACOES_URL);

const CHAVE_AGENDADAS = 'consultaFacil.notificacoes.agendadas';
const CANAL_ANDROID = 'consultas';
const ANTECEDENCIA_MS = 24 * 60 * 60 * 1000;
const ANTECEDENCIA_PROXIMA_MS = 60 * 60 * 1000;

type LembreteAgendado = {
  notificacaoId: string;
  data: string;
  hora: string;
};

type MapaAgendados = Record<string, LembreteAgendado>;

export type ResultadoLembretes = {
  ativo: boolean;
  agendados: number;
  mensagem: string;
};

export async function registrarTokenPush(token: string): Promise<void> {
  if (!notificacoesDisponiveis) return;
  await apiFetch<void>(NOTIFICACOES_URL, { method: 'POST', body: { token } });
}

export function lembretesLocaisDisponiveis(): boolean {
  return Platform.OS !== 'web';
}

function configurarHandler() {
  if (!lembretesLocaisDisponiveis()) return;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function garantirCanalAndroid(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await setNotificationChannelAsync(CANAL_ANDROID, {
    name: 'Lembretes de consulta',
    description: 'Avisos sobre consultas agendadas no Consulta Fácil.',
    importance: AndroidImportance.DEFAULT,
    lightColor: '#0891b2',
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    showBadge: true,
  });
}

async function permissaoConcedida(): Promise<boolean> {
  if (!lembretesLocaisDisponiveis()) return false;

  const atual = await getPermissionsAsync();
  return atual.granted;
}

export async function solicitarPermissaoLembretes(): Promise<boolean> {
  if (!lembretesLocaisDisponiveis()) return false;

  const atual = await getPermissionsAsync();
  if (atual.granted) return true;
  if (!atual.canAskAgain) return false;

  const pedido = await requestPermissionsAsync();
  return pedido.granted;
}

async function lerAgendados(): Promise<MapaAgendados> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_AGENDADAS);
    return bruto ? (JSON.parse(bruto) as MapaAgendados) : {};
  } catch {
    return {};
  }
}

async function salvarAgendados(mapa: MapaAgendados): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE_AGENDADAS, JSON.stringify(mapa));
  } catch {
    return;
  }
}

function dataDaConsulta(agendamento: Agendamento): Date | null {
  const [ano, mes, dia] = agendamento.data_consulta.slice(0, 10).split('-').map(Number);
  const [hora, minuto] = agendamento.hora_consulta.slice(0, 5).split(':').map(Number);

  if (!ano || !mes || !dia || Number.isNaN(hora) || Number.isNaN(minuto)) return null;

  const data = new Date(ano, mes - 1, dia, hora, minuto);
  return Number.isNaN(data.getTime()) ? null : data;
}

function consultaFutura(agendamento: Agendamento): boolean {
  if (agendamento.status !== 'AGENDADO' && agendamento.status !== 'CONFIRMADO') return false;
  const data = dataDaConsulta(agendamento);
  if (!data) return false;
  return data.getTime() > Date.now();
}

function calcularQuandoLembrar(consulta: Date): Date | null {
  const agora = Date.now();
  const antecedencia = new Date(consulta.getTime() - ANTECEDENCIA_MS);
  if (antecedencia.getTime() > agora) return antecedencia;

  const proxima = new Date(consulta.getTime() - ANTECEDENCIA_PROXIMA_MS);
  if (proxima.getTime() > agora) return proxima;

  return null;
}

async function cancelarLembrete(mapa: MapaAgendados, id: string): Promise<boolean> {
  const item = mapa[id];
  if (!item) return true;

  try {
    await cancelScheduledNotificationAsync(item.notificacaoId);
    delete mapa[id];
    return true;
  } catch {
    return false;
  }
}

export async function agendarLembretesLocais(
  consultas: Agendamento[],
): Promise<ResultadoLembretes> {
  if (!lembretesLocaisDisponiveis()) {
    return {
      ativo: false,
      agendados: 0,
      mensagem: 'Lembretes locais não estão disponíveis na versão web. Acompanhe seus avisos aqui.',
    };
  }

  const permitido = await solicitarPermissaoLembretes();
  if (!permitido) {
    return {
      ativo: false,
      agendados: 0,
      mensagem:
        'Não foi possível ativar os lembretes. Verifique a permissão de notificações do aparelho.',
    };
  }

  configurarHandler();
  await garantirCanalAndroid();

  const mapa = await lerAgendados();
  const futuras = new Map<string, Agendamento>();

  consultas.forEach((agendamento) => {
    if (consultaFutura(agendamento)) {
      futuras.set(String(agendamento.id_agendamento), agendamento);
    }
  });

  for (const id of Object.keys(mapa)) {
    if (!futuras.has(id)) await cancelarLembrete(mapa, id);
  }

  let agendados = 0;

  for (const [id, agendamento] of futuras) {
    const consulta = dataDaConsulta(agendamento);
    if (!consulta) continue;

    const existente = mapa[id];
    const quando = calcularQuandoLembrar(consulta);

    if (!quando) {
      if (existente) delete mapa[id];
      continue;
    }

    if (
      existente &&
      existente.data === agendamento.data_consulta &&
      existente.hora === agendamento.hora_consulta
    ) {
      agendados += 1;
      continue;
    }

    if (existente) {
      const cancelado = await cancelarLembrete(mapa, id);
      if (!cancelado) continue;
    }

    try {
      const notificacaoId = await scheduleNotificationAsync({
        content: {
          title: 'Lembrete de consulta',
          body: 'Você tem uma consulta agendada. Abra o app para ver os detalhes.',
          data: { id_agendamento: agendamento.id_agendamento },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: quando,
          channelId: CANAL_ANDROID,
        },
      });

      mapa[id] = {
        notificacaoId,
        data: agendamento.data_consulta,
        hora: agendamento.hora_consulta,
      };
      agendados += 1;
    } catch {
      continue;
    }
  }

  await salvarAgendados(mapa);

  if (agendados === 0) {
    return {
      ativo: true,
      agendados,
      mensagem: 'Você não tem consultas futuras para lembrar agora.',
    };
  }

  return {
    ativo: true,
    agendados,
    mensagem: `Lembretes ativados para ${agendados} ${
      agendados === 1 ? 'consulta futura' : 'consultas futuras'
    }.`,
  };
}

export async function sincronizarLembretesAtivos(consultas: Agendamento[]): Promise<void> {
  if (!lembretesLocaisDisponiveis()) return;
  if (!(await permissaoConcedida())) return;
  await agendarLembretesLocais(consultas);
}
