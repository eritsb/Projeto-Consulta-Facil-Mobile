// Notificações locais no celular do paciente (expo-notifications).
// O próprio app mostra e programa os avisos: não depende do backend nem de push remoto,
// por isso funciona no Expo Go e no APK, com o app aberto ou fechado.
//   - Na hora: consulta agendada, cancelada ou reagendada.
//   - Lembretes: 24 h e 1 h antes de cada consulta agendada.
// Qualquer falha aqui é ignorada: notificação nunca pode impedir um agendamento.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { dataHoraConsulta, type ConsultaPaciente } from './paciente';

const CANAL = 'consultas';
const PREFIXO_LEMBRETE = 'lembrete-';
const ANTECEDENCIAS = [
  { horas: 24, titulo: 'Sua consulta é amanhã' },
  { horas: 1, titulo: 'Sua consulta é daqui a 1 hora' },
];

const suportado = Platform.OS === 'android' || Platform.OS === 'ios';
let configurado = false;

// Mostra o aviso mesmo com o app aberto e cria o canal do Android (obrigatório no Android 8+).
async function configurar() {
  if (configurado) return;
  configurado = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Consultas',
      description: 'Confirmações e lembretes das suas consultas',
      importance: AndroidImportance.HIGH,
      lightColor: '#0891b2',
    });
  }
}

async function temPermissao(pedirSeFaltar: boolean): Promise<boolean> {
  const atual = await Notifications.getPermissionsAsync();
  if (atual.granted) return true;
  if (!pedirSeFaltar || !atual.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

function descricao(consulta: ConsultaPaciente): string {
  const quem = consulta.nome && consulta.nome !== 'Profissional' ? ` com ${consulta.nome}` : '';
  const onde = consulta.clinica ? ` — ${consulta.clinica}` : '';
  return `${consulta.especialidade}${quem}, ${consulta.data} às ${consulta.hora}${onde}`;
}

// Aviso imediato. Pede a permissão na primeira vez (quando o paciente acabou de agir).
// Devolve true quando o aviso saiu, ou seja, a permissão está concedida.
async function avisarAgora(titulo: string, corpo: string): Promise<boolean> {
  if (!suportado) return false;
  try {
    await configurar();
    if (!(await temPermissao(true))) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: titulo, body: corpo, sound: 'default' },
      trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
    });
    return true;
  } catch {
    // sem notificação, o fluxo segue normalmente
    return false;
  }
}

export function avisarConsultaAgendada(consulta: ConsultaPaciente | null) {
  return avisarAgora(
    'Consulta agendada ✅',
    consulta ? descricao(consulta) : 'Seu agendamento foi confirmado. Veja os detalhes em Agendamentos.',
  );
}

export function avisarConsultaCancelada(consulta: ConsultaPaciente) {
  return avisarAgora('Consulta cancelada', descricao(consulta));
}

export function avisarConsultaReagendada(nova: ConsultaPaciente | null) {
  return avisarAgora(
    'Consulta reagendada 📅',
    nova ? `Novo horário: ${descricao(nova)}` : 'Seu novo horário foi confirmado. Veja os detalhes em Agendamentos.',
  );
}

// Reprograma os lembretes a partir da lista atual de consultas agendadas.
// Chamado sempre que a lista muda (login, agendar, cancelar, reagendar): assim uma consulta
// cancelada pelo admin some dos lembretes na próxima vez que o app carregar as consultas.
// Não pede permissão: só programa se o paciente já tiver permitido.
export async function sincronizarLembretes(agendadas: ConsultaPaciente[]) {
  if (!suportado) return;
  try {
    await configurar();
    await limparLembretes();
    if (!(await temPermissao(false))) return;

    const agora = Date.now();
    for (const consulta of agendadas) {
      const inicio = dataHoraConsulta(consulta);
      if (!inicio) continue;
      for (const { horas, titulo } of ANTECEDENCIAS) {
        const quando = new Date(inicio.getTime() - horas * 3600000);
        if (quando.getTime() <= agora) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: `${PREFIXO_LEMBRETE}${consulta.id}-${horas}h`,
          content: { title: titulo, body: descricao(consulta), sound: 'default' },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: quando,
            ...(Platform.OS === 'android' ? { channelId: CANAL } : {}),
          },
        });
      }
    }
  } catch {
    // lembrete é um extra: falha silenciosa
  }
}

// Remove os lembretes programados (também usado ao sair da conta).
export async function limparLembretes() {
  if (!suportado) return;
  try {
    const programadas = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      programadas
        .filter((n) => n.identifier.startsWith(PREFIXO_LEMBRETE))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // nada a fazer
  }
}
