// Dados do painel do profissional, vindos da API (/api-docs).
//
// As consultas vêm de GET /agendamentos/profissional/me (agenda do profissional logado, com o nome do
// paciente). Se o backend ainda não tiver essa rota, o painel entra no modo restrito: as consultas são
// montadas a partir dos horários reservados, sem o nome do paciente e sem confirmar/cancelar.

import type { Usuario } from './autenticacao';
import { mapaDeEspecialidades } from './especialidades';
import { buscar, comoLista, ErroApi, comoObjeto, enviar, lerData, lerHora, type Bruto } from './http';

export type StatusAgendamento = 'AGENDADO' | 'CONFIRMADO' | 'CANCELADO' | 'REALIZADO' | string;

export type AgendamentoProfissional = {
  id: number | string;
  idProfissional: number | string | null;
  idDisponibilidade: number | string | null;
  idPaciente: number | string | null;
  pacienteNome: string | null;
  especialidade: string | null;
  clinica: string | null;
  data: string;
  hora: string;
  status: StatusAgendamento;
  criadoEm: string | null;
  atualizadoEm: string | null;
};

export type DisponibilidadeProfissional = {
  id: number | string;
  data: string;
  horaInicio: string;
  horaFim: string;
  status: string;
};

export type ResumoProfissional = {
  id: number | string;
  nome: string;
  especialidade: string | null;
  clinica: string | null;
};

export type PainelProfissional = {
  profissional: ResumoProfissional;
  disponibilidades: DisponibilidadeProfissional[];
  agendamentos: AgendamentoProfissional[];
  // true quando o backend ainda não tem GET /agendamentos/profissional/me. Nesse caso as consultas vêm
  // dos horários RESERVADO, sem nome do paciente e sem ações.
  restrito: boolean;
};

// "dr kennedy" / "DR. KENNEDY" -> "Dr. Kennedy". Não inventa o "Dr." quando o cadastro não tem.
export function formatarNomeProfissional(nome: unknown): string {
  const palavrasMinusculas = ['da', 'de', 'do', 'das', 'dos', 'e'];
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);

  return partes
    .map((palavra, indice) => {
      const minuscula = palavra.toLowerCase();
      if (indice === 0 && /^dra?\.?$/.test(minuscula)) return minuscula.startsWith('dra') ? 'Dra.' : 'Dr.';
      if (indice > 0 && palavrasMinusculas.includes(minuscula)) return minuscula;
      return minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
    })
    .join(' ');
}

// "Dr. Carlos Mendes" -> "CM"; "Dr. Kennedy" -> "KE"
export function iniciaisDoNome(nome: unknown): string {
  const palavras = String(nome || '')
    .replace(/^dra?\.?\s+/i, '')
    .split(/\s+/)
    .filter((p) => p && !['da', 'de', 'do', 'das', 'dos', 'e'].includes(p.toLowerCase()));
  if (palavras.length === 0) return '?';
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[palavras.length - 1][0]).toUpperCase();
}

// Descobre o id do profissional logado: primeiro no que o login devolveu, depois em GET /auth/perfil.
async function descobrirIdProfissional(usuario: Usuario): Promise<number | string> {
  const direto = usuario.id_profissional ?? usuario.profissional?.id_profissional ?? usuario.id;
  if (direto != null) return direto;

  const perfil = comoObjeto(await buscar('/auth/perfil', usuario.token));
  const id = perfil.id_profissional ?? perfil.profissional?.id_profissional ?? perfil.id;
  if (id == null) throw new Error('Não foi possível identificar o profissional logado.');
  return id;
}

function lerDisponibilidade(item: Bruto): DisponibilidadeProfissional {
  return {
    id: item.id_disponibilidade ?? item.id,
    data: lerData(item.data),
    horaInicio: lerHora(item.hora_inicio),
    horaFim: lerHora(item.hora_fim),
    status: String(item.status || '').toUpperCase(),
  };
}

function lerAgendamento(
  item: Bruto,
  disponibilidadePorId: Map<string, DisponibilidadeProfissional>,
): AgendamentoProfissional {
  const idDisponibilidade = item.id_disponibilidade ?? item.disponibilidade?.id_disponibilidade ?? null;
  const disponibilidade = disponibilidadePorId.get(String(idDisponibilidade));

  return {
    id: item.id_agendamento ?? item.id,
    idProfissional: item.id_profissional ?? item.profissional?.id_profissional ?? item.profissional?.id ?? null,
    idDisponibilidade,
    idPaciente: item.id_paciente ?? item.paciente?.id_paciente ?? item.paciente?.id ?? null,
    pacienteNome: item.paciente_nome ?? item.nome_paciente ?? item.paciente?.nome ?? null,
    especialidade: item.especialidade_nome ?? item.nome_especialidade ?? item.especialidade?.nome ?? null,
    clinica: item.clinica_nome ?? item.nome_clinica ?? item.clinica?.nome ?? null,
    data:
      lerData(item.data_consulta ?? item.data ?? item.data_agendamento ?? item.disponibilidade?.data) ||
      disponibilidade?.data ||
      '',
    hora:
      lerHora(item.hora_consulta ?? item.hora_inicio ?? item.hora ?? item.horario ?? item.disponibilidade?.hora_inicio) ||
      disponibilidade?.horaInicio ||
      '',
    status: String(item.status || '').toUpperCase(),
    criadoEm: item.criado_em ?? item.created_at ?? item.data_criacao ?? item.data_cadastro ?? null,
    atualizadoEm: item.atualizado_em ?? item.updated_at ?? item.data_atualizacao ?? null,
  };
}

async function buscarNomePaciente(idPaciente: number | string, token: string | null): Promise<string | null> {
  try {
    const paciente = comoObjeto(await buscar(`/pacientes/${idPaciente}`, token));
    return paciente.nome ?? null;
  } catch {
    return null;
  }
}

async function nomeDaClinica(bruto: Bruto, token: string | null): Promise<string | null> {
  let clinica: string | null = bruto.clinica_nome ?? bruto.nome_clinica ?? bruto.clinica?.nome ?? null;
  const idClinica = bruto.id_clinica ?? bruto.clinica?.id_clinica;
  if (!clinica && idClinica != null) {
    try {
      clinica = comoObjeto(await buscar(`/clinicas/${idClinica}`, token)).nome ?? null;
    } catch {
      clinica = null;
    }
  }
  return clinica;
}

async function nomeDaEspecialidade(bruto: Bruto, token: string | null): Promise<string | null> {
  const registro = await mapaDeEspecialidades(token);
  return (
    registro.get(String(bruto.id_especialidade ?? bruto.especialidade?.id_especialidade))?.nome ??
    bruto.especialidade_nome ??
    bruto.nome_especialidade ??
    (typeof bruto.especialidade === 'string' ? bruto.especialidade : bruto.especialidade?.nome) ??
    null
  );
}

export async function carregarPainelProfissional(usuario: Usuario): Promise<PainelProfissional> {
  const token = usuario.token;
  const idProfissional = await descobrirIdProfissional(usuario);

  const [dadosProfissional, dadosDisponibilidades, dadosAgendamentos] = await Promise.all([
    buscar(`/profissionais/${idProfissional}`, token),
    buscar(`/disponibilidades/profissional/${idProfissional}`, token),
    // 404/403: backend sem a rota da agenda do profissional -> modo restrito
    buscar('/agendamentos/profissional/me', token).catch((e) => {
      if (e instanceof ErroApi && (e.status === 403 || e.status === 404)) return null;
      throw e;
    }),
  ]);

  const profissional = comoObjeto(dadosProfissional);
  const disponibilidades = comoLista(dadosDisponibilidades).map(lerDisponibilidade);
  const disponibilidadePorId = new Map(disponibilidades.map((d) => [String(d.id), d]));
  const restrito = dadosAgendamentos === null;

  // Só os agendamentos deste profissional. Sem acesso à lista, cada horário reservado vira uma consulta.
  const agendamentos: AgendamentoProfissional[] = restrito
    ? disponibilidades
        .filter((d) => d.status === 'RESERVADO')
        .map((d) => ({
          id: `horario-${d.id}`,
          idProfissional,
          idDisponibilidade: d.id,
          idPaciente: null,
          pacienteNome: 'Paciente agendado',
          especialidade: null,
          clinica: null,
          data: d.data,
          hora: d.horaInicio,
          status: 'AGENDADO',
          criadoEm: null,
          atualizadoEm: null,
        }))
    : comoLista(dadosAgendamentos)
        .map((item) => lerAgendamento(item, disponibilidadePorId))
        .filter(
          (a) =>
            String(a.idProfissional) === String(idProfissional) ||
            (a.idProfissional == null && disponibilidadePorId.has(String(a.idDisponibilidade))),
        );

  const [clinica, especialidade] = await Promise.all([
    nomeDaClinica(profissional, token),
    nomeDaEspecialidade(profissional, token),
  ]);

  // Nome do paciente, quando o agendamento não traz
  const idsSemNome = [
    ...new Set(agendamentos.filter((a) => !a.pacienteNome && a.idPaciente != null).map((a) => String(a.idPaciente))),
  ];
  const nomes = new Map(
    await Promise.all(idsSemNome.map(async (id) => [id, await buscarNomePaciente(id, token)] as const)),
  );
  agendamentos.forEach((a) => {
    if (!a.pacienteNome) a.pacienteNome = nomes.get(String(a.idPaciente)) ?? 'Paciente';
  });

  return {
    profissional: {
      id: idProfissional,
      nome: formatarNomeProfissional(profissional.nome ?? usuario.nome ?? 'Profissional'),
      especialidade,
      clinica,
    },
    disponibilidades,
    agendamentos,
    restrito,
  };
}

// ---------- Ações sobre um agendamento ----------

// Situação atual do agendamento (GET /agendamentos/{id}), para a tela de detalhes não mostrar dado velho
export async function buscarStatusAgendamento(id: number | string, token: string | null): Promise<string | null> {
  const agendamento = comoObjeto(await buscar(`/agendamentos/${id}`, token));
  const status = agendamento.status ?? agendamento.agendamento?.status;
  return status ? String(status).toUpperCase() : null;
}

const SO_DA_PROPRIA_AGENDA = { 403: 'Você só pode alterar consultas da sua própria agenda.' };

// PATCH /agendamentos/{id}/confirmar: o paciente recebe a notificação de confirmação
export function confirmarAgendamento(id: number | string, token: string | null) {
  return enviar(`/agendamentos/${id}/confirmar`, 'PATCH', null, token, 'Não foi possível confirmar a consulta.', SO_DA_PROPRIA_AGENDA);
}

// PATCH /agendamentos/{id}/cancelar
export function cancelarAgendamento(id: number | string, token: string | null) {
  return enviar(`/agendamentos/${id}/cancelar`, 'PATCH', null, token, 'Não foi possível cancelar a consulta.', SO_DA_PROPRIA_AGENDA);
}

// ---------- Perfil ----------

export type PerfilProfissional = {
  id: number | string;
  cadastro: Bruto;
  nome: string;
  cpf: string | null;
  registro: string | null;
  conselho: string | null;
  especialidade: string | null;
  clinica: string | null;
  telefone: string;
  email: string;
  ativo: boolean | null;
};

// Dados do cadastro do profissional logado (GET /profissionais/{id}).
export async function carregarPerfil(usuario: Usuario): Promise<PerfilProfissional> {
  const token = usuario.token;
  const id = await descobrirIdProfissional(usuario);
  const bruto = comoObjeto(await buscar(`/profissionais/${id}`, token));

  const [clinica, especialidade] = await Promise.all([
    nomeDaClinica(bruto, token),
    nomeDaEspecialidade(bruto, token),
  ]);

  const ativo = bruto.ativo ?? bruto.status;
  return {
    id,
    cadastro: bruto,
    nome: formatarNomeProfissional(bruto.nome ?? usuario.nome ?? ''),
    cpf: bruto.cpf ?? null,
    registro: bruto.registro_profissional ?? null,
    conselho: bruto.conselho ?? null,
    especialidade,
    clinica,
    telefone: bruto.telefone ?? '',
    email: bruto.email ?? '',
    // true, false ou null (a API não informou)
    ativo: ativo == null ? null : ativo === true || ativo === 1 || String(ativo).toUpperCase() === 'ATIVO',
  };
}

// PUT /profissionais/{id} é parcial no servidor: enviamos só telefone e e-mail, o resto fica como está.
export function salvarContato(
  perfil: PerfilProfissional,
  { telefone, email }: { telefone: string; email: string },
  token: string | null,
) {
  return enviar(`/profissionais/${perfil.id}`, 'PUT', { telefone, email }, token, 'Não foi possível salvar suas alterações.', {
    400: 'Confira o telefone e o e-mail informados.',
    409: 'Este e-mail já está em uso por outro cadastro.',
    403: 'O servidor só permite que o administrador altere esses dados. Peça a alteração ao admin da clínica.',
  });
}

// "24.501" + "CRM-PE" -> "CRM-PE 24.501" (sem repetir o conselho se o registro já o trouxer)
export function registroCompleto(registro: unknown, conselho: unknown): string {
  if (!registro) return '';
  return conselho && !String(registro).toUpperCase().includes(String(conselho).toUpperCase())
    ? `${conselho} ${registro}`
    : String(registro);
}
