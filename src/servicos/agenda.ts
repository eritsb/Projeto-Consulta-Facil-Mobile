// Monta o que as telas "Minha Agenda" e "Consultas" do profissional mostram.
//  - Horário com consulta marcada (não cancelada)  -> cartão da consulta
//  - Horário cadastrado e ainda DISPONIVEL         -> "Horário disponível"
//  - Intervalo de 1h ou mais entre dois horários   -> divisor "Intervalo"

import type { AgendamentoProfissional, PainelProfissional } from './profissional';

export type ClasseSituacao = 'aguardando' | 'confirmada' | 'realizada' | 'cancelada';

export const situacoes: Record<string, { rotulo: string; classe: ClasseSituacao }> = {
  AGENDADO: { rotulo: 'Aguardando', classe: 'aguardando' },
  CONFIRMADO: { rotulo: 'Confirmada', classe: 'confirmada' },
  REALIZADO: { rotulo: 'Realizada', classe: 'realizada' },
  CANCELADO: { rotulo: 'Cancelada', classe: 'cancelada' },
};

export function situacaoDe(status: string) {
  return situacoes[status] ?? { rotulo: status || 'Sem status', classe: 'realizada' as ClasseSituacao };
}

function emMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function consultasAtivas(painel: PainelProfissional, data: string) {
  return painel.agendamentos.filter((a) => a.data === data && a.status !== 'CANCELADO');
}

// Consultas de um dia, em ordem de horário
export function consultasDoDia(painel: PainelProfissional, data: string) {
  return consultasAtivas(painel, data).sort((a, b) => a.hora.localeCompare(b.hora));
}

// Datas ("AAAA-MM-DD") que têm consulta, para marcar no calendário
export function datasComConsulta(painel: PainelProfissional) {
  return new Set(painel.agendamentos.filter((a) => a.status !== 'CANCELADO' && a.data).map((a) => a.data));
}

// Datas que têm algum horário cadastrado ou consulta
export function datasComAgenda(painel: PainelProfissional) {
  return new Set([
    ...painel.disponibilidades.map((d) => d.data),
    ...painel.agendamentos.filter((a) => a.status !== 'CANCELADO').map((a) => a.data),
  ]);
}

export type ItemDoDia =
  | { tipo: 'consulta'; chave: string; hora: string; horaFim: string | null; consulta: AgendamentoProfissional }
  | { tipo: 'livre'; chave: string; hora: string; horaFim: string }
  | { tipo: 'intervalo'; chave: string; hora: string };

// Linha do tempo de um dia: consultas, horários livres e intervalos
export function montarDia(painel: PainelProfissional, data: string): ItemDoDia[] {
  const ativas = consultasAtivas(painel, data);
  const usadas = new Set<string>();
  const itens: ItemDoDia[] = [];

  painel.disponibilidades
    .filter((d) => d.data === data)
    .forEach((d) => {
      const consulta = ativas.find((a) => a.idDisponibilidade != null && String(a.idDisponibilidade) === String(d.id));
      if (consulta) {
        usadas.add(String(consulta.id));
        itens.push({ tipo: 'consulta', chave: `c${consulta.id}`, hora: d.horaInicio, horaFim: d.horaFim, consulta });
      } else if (d.status === 'DISPONIVEL') {
        itens.push({ tipo: 'livre', chave: `d${d.id}`, hora: d.horaInicio, horaFim: d.horaFim });
      }
    });

  // Consultas que não casaram com nenhum horário cadastrado continuam aparecendo
  ativas
    .filter((a) => !usadas.has(String(a.id)))
    .forEach((a) => itens.push({ tipo: 'consulta', chave: `c${a.id}`, hora: a.hora, horaFim: null, consulta: a }));

  itens.sort((a, b) => a.hora.localeCompare(b.hora));

  const comIntervalos: ItemDoDia[] = [];
  itens.forEach((item, indice) => {
    const anterior = itens[indice - 1];
    const fimAnterior = anterior && anterior.tipo !== 'intervalo' ? anterior.horaFim : null;
    if (fimAnterior && item.hora && emMinutos(item.hora) - emMinutos(fimAnterior) >= 60) {
      comIntervalos.push({ tipo: 'intervalo', chave: `i${indice}`, hora: fimAnterior });
    }
    comIntervalos.push(item);
  });
  return comIntervalos;
}

// ---------- Aba Consultas: filtros ----------
export const filtrosConsultas = [
  { id: 'hoje', rotulo: 'Hoje', vazio: 'Nenhuma consulta para hoje.' },
  { id: 'proximas', rotulo: 'Próximas', vazio: 'Nenhuma consulta futura agendada.' },
  { id: 'realizadas', rotulo: 'Realizadas', vazio: 'Nenhuma consulta realizada.' },
  { id: 'canceladas', rotulo: 'Canceladas', vazio: 'Nenhuma consulta cancelada.' },
] as const;

export type FiltroConsultas = (typeof filtrosConsultas)[number]['id'];

const porHorarioCrescente = (a: AgendamentoProfissional, b: AgendamentoProfissional) =>
  `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`);

export function consultasDoFiltro(painel: PainelProfissional, filtro: FiltroConsultas, hoje: string) {
  const todas = painel.agendamentos;
  switch (filtro) {
    case 'hoje':
      return todas.filter((a) => a.data === hoje && a.status !== 'CANCELADO').sort(porHorarioCrescente);
    case 'proximas':
      return todas
        .filter((a) => a.data > hoje && (a.status === 'AGENDADO' || a.status === 'CONFIRMADO'))
        .sort(porHorarioCrescente);
    case 'realizadas':
      return todas.filter((a) => a.status === 'REALIZADO').sort((a, b) => porHorarioCrescente(b, a));
    case 'canceladas':
      return todas.filter((a) => a.status === 'CANCELADO').sort((a, b) => porHorarioCrescente(b, a));
    default:
      return [];
  }
}
