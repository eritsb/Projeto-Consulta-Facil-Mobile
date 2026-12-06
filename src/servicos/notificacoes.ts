// Notificações. A API não tem endpoint de notificações: elas são montadas a partir dos dados
// já carregados. "Lida ou não lida" fica salvo no aparelho (armazenamento.ts).

import type { ConsultaPaciente } from './paciente';
import type { PainelProfissional } from './profissional';
import { dataLocal, MESES_CURTOS, paraISO, rotuloDia } from './datas';

export type Notificacao = {
  id: string;
  icone: string;
  titulo: string;
  texto: string;
  quando?: string;
  lida?: boolean;
};

// Data/hora em que a notificação aconteceu -> "Agora", "2h atrás", "Ontem", "18 out"
export function tempoRelativo(valor: string | null, agora = new Date()): string {
  if (!valor) return '';
  const momento = new Date(valor);
  if (Number.isNaN(momento.getTime())) return '';

  const minutos = Math.floor((agora.getTime() - momento.getTime()) / 60000);
  if (minutos < 1) return 'Agora';
  if (minutos < 60) return `${minutos} min atrás`;

  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas}h atrás`;

  const dias = Math.round((dataLocal(paraISO(agora)).getTime() - dataLocal(paraISO(momento)).getTime()) / 86400000);
  if (dias <= 1) return 'Ontem';
  return `${momento.getDate()} ${MESES_CURTOS[momento.getMonth()]}`;
}

// ---------- Profissional ----------
//   - Lembrete de agenda: há consultas hoje.
//   - Nova consulta agendada: consulta futura com situação AGENDADO.
//   - Consulta cancelada: consulta futura com situação CANCELADO.
export function gerarNotificacoes(painel: PainelProfissional, hoje: string, horaAgora: string): Notificacao[] {
  const agora = `${hoje} ${horaAgora}`;
  const futuras = painel.agendamentos.filter((a) => a.data && `${a.data} ${a.hora}` >= agora);
  const porHorario = (a: { data: string; hora: string }, b: { data: string; hora: string }) =>
    `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`);
  const lista: Notificacao[] = [];

  const hojeAtivas = painel.agendamentos.filter((a) => a.data === hoje && a.status !== 'CANCELADO').sort(porHorario);
  if (hojeAtivas.length > 0) {
    const n = hojeAtivas.length;
    lista.push({
      id: `lembrete-${hoje}`,
      icone: '🔔',
      titulo: 'Lembrete de agenda',
      texto: `Você possui ${n} ${n === 1 ? 'consulta' : 'consultas'} hoje. Primeira às ${hojeAtivas[0].hora}.`,
      quando: 'Hoje',
    });
  }

  futuras
    .filter((a) => a.status === 'CANCELADO')
    .sort(porHorario)
    .forEach((a) =>
      lista.push({
        id: `cancelada-${a.id}`,
        icone: '❌',
        titulo: 'Consulta cancelada',
        texto: `A consulta de ${a.pacienteNome} de ${rotuloDia(a.data, hoje)} às ${a.hora} foi cancelada.`,
        quando: tempoRelativo(a.atualizadoEm ?? a.criadoEm),
      }),
    );

  futuras
    .filter((a) => a.status === 'AGENDADO')
    .sort(porHorario)
    .forEach((a) =>
      lista.push({
        id: `nova-${a.id}`,
        icone: '📅',
        titulo: 'Nova consulta agendada',
        texto: `${a.pacienteNome} — ${rotuloDia(a.data, hoje)} às ${a.hora}`,
        quando: tempoRelativo(a.criadoEm),
      }),
    );

  return lista.slice(0, 30);
}

// ---------- Paciente ----------
//   - Consulta confirmada: o profissional confirmou uma consulta futura.
//   - Lembrete de consulta: a consulta acontece em até N dias (N vem de Perfil > Configurações).
//   - Consulta cancelada: cancelamentos de consultas recentes ou futuras.
function dataHora(consulta: ConsultaPaciente): Date | null {
  if (!consulta.dataISO || !consulta.hora) return null;
  const [ano, mes, dia] = consulta.dataISO.split('-').map(Number);
  const [h, m] = consulta.hora.split(':').map(Number);
  return new Date(ano, mes - 1, dia, h, m);
}

export function gerarNotificacoesPaciente(
  consultas: ConsultaPaciente[],
  lembreteDias: number,
  agora = new Date(),
): Notificacao[] {
  const hoje = paraISO(agora);
  const limite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + lembreteDias, 23, 59, 59);
  const semana = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 7);
  const lista: (Notificacao & { ordem: number })[] = [];

  consultas.forEach((consulta) => {
    const quando = dataHora(consulta);
    if (!quando) return;
    const futura = quando >= agora;
    const dia = rotuloDia(consulta.dataISO, hoje);
    const resumo = `${consulta.nome} · ${consulta.especialidade}`;

    if (consulta.statusApi === 'CANCELADO') {
      if (quando >= semana) {
        lista.push({
          id: `cancelada-${consulta.id}`,
          ordem: quando.getTime(),
          icone: '❌',
          titulo: 'Consulta cancelada',
          texto: `A consulta com ${resumo} de ${dia} às ${consulta.hora} foi cancelada.`,
        });
      }
      return;
    }

    if (!futura || consulta.statusApi === 'REALIZADO') return;

    if (quando <= limite) {
      lista.push({
        id: `lembrete-${consulta.id}-${consulta.dataISO}-${consulta.hora}`,
        ordem: quando.getTime(),
        icone: '🔔',
        titulo: 'Lembrete de consulta',
        texto: `Você tem consulta ${dia} às ${consulta.hora}: ${resumo}.`,
      });
    }

    if (consulta.statusApi === 'CONFIRMADO') {
      lista.push({
        id: `confirmada-${consulta.id}-${consulta.dataISO}-${consulta.hora}`,
        ordem: quando.getTime() + 1,
        icone: '✅',
        titulo: 'Consulta confirmada',
        texto: `Sua consulta com ${resumo} foi confirmada para ${dia} às ${consulta.hora}.`,
      });
    }
  });

  return lista.sort((a, b) => a.ordem - b.ordem);
}
