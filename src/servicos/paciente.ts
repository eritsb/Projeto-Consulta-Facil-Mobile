// Dados do paciente logado, vindos da API (/api-docs):
//   POST /pacientes                      cadastro
//   GET  /pacientes/{id}                 cadastro
//   PUT  /pacientes/{id}                 atualizar cadastro (e senha, ver alterarSenha)
//   GET  /agendamentos/paciente/{id}     consultas do paciente
//   POST /agendamentos                   agendar (ver catalogo.ts)
//   PATCH /agendamentos/{id}/cancelar    cancelar
//
// Os agendamentos são os mesmos registros que o profissional vê; agendar/cancelar aqui já aparece
// na agenda do profissional.

import { lerPayloadDoToken, realizarLogin, type Usuario } from './autenticacao';
import {
  carregarCatalogo,
  criarAgendamento,
  iconeDaEspecialidade,
  lerDisponibilidade,
  type Catalogo,
  type ClinicaCatalogo,
  type Disponibilidade,
  type Id,
  type ProfissionalCatalogo,
} from './catalogo';
import { API_URL } from './config';
import { dataCompleta, dataCurta } from './datas';
import { buscar, comoLista, comoObjeto, enviar, lerData, lerHora, type Bruto } from './http';
import { cancelarAgendamento } from './profissional';

export { cancelarAgendamento, criarAgendamento };

// ---------- Cadastro ----------

export type NovoPaciente = {
  nome: string;
  cpf: string;
  data_nascimento: string;
  telefone: string;
  email: string;
  senha: string;
  endereco: string;
};

export async function cadastrarPaciente(dados: NovoPaciente): Promise<void> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/pacientes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dados),
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }
  if (!resposta.ok) {
    let doServidor: string | null = null;
    try {
      const corpo = await resposta.json();
      doServidor = typeof corpo?.erro === 'string' && corpo.erro.length <= 200 ? corpo.erro : null;
    } catch {
      doServidor = null;
    }
    throw new Error(doServidor ?? 'Erro ao realizar o cadastro. Verifique os dados preenchidos.');
  }
}

// ---------- Quem é o paciente logado ----------

function comoIdValido(valor: unknown): number | null {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

const idsEmCache = new Map<string, number>();

// Procura o id do paciente na resposta do login, no token (JWT) e, por último, em GET /auth/perfil.
export async function descobrirIdPaciente(usuario: Usuario): Promise<number> {
  if (usuario.token && idsEmCache.has(usuario.token)) return idsEmCache.get(usuario.token)!;

  const payload = usuario.token ? lerPayloadDoToken(usuario.token) : {};
  let id = [usuario.id_paciente, usuario.paciente?.id_paciente, payload.id_paciente, usuario.id, payload.id, payload.sub]
    .map(comoIdValido)
    .find((valor) => valor !== null);

  if (id == null) {
    const perfil = comoObjeto(await buscar('/auth/perfil', usuario.token));
    id = [perfil.id_paciente, perfil.paciente?.id_paciente, perfil.id].map(comoIdValido).find((valor) => valor !== null);
  }

  if (id == null) throw new Error('Não foi possível identificar o paciente logado.');
  if (usuario.token) idsEmCache.set(usuario.token, id);
  return id;
}

export type Paciente = {
  id: number;
  cadastro: Bruto | null;
  nome: string;
  email: string;
  telefone: string;
  dataNascimento: string;
};

export async function carregarPaciente(id: number, token: string | null): Promise<Paciente> {
  const bruto = comoObjeto(await buscar(`/pacientes/${id}`, token));
  return {
    id,
    cadastro: bruto,
    nome: bruto.nome ?? '',
    email: bruto.email ?? '',
    telefone: bruto.telefone ?? '',
    dataNascimento: lerData(bruto.data_nascimento ?? bruto.dataNascimento ?? ''),
  };
}

// O PUT não tem corpo documentado. Enviamos o cadastro completo (campos do POST) com as alterações,
// para nada ser apagado.
function corpoDoCadastro(paciente: Paciente, alteracoes: Bruto): Bruto {
  const c = paciente.cadastro ?? {};
  const corpo: Bruto = {
    nome: paciente.nome,
    cpf: c.cpf,
    data_nascimento: paciente.dataNascimento || lerData(c.data_nascimento ?? ''),
    email: paciente.email,
    telefone: paciente.telefone,
    endereco: c.endereco,
    ...alteracoes,
  };
  Object.keys(corpo).forEach((chave) => {
    if (corpo[chave] == null || corpo[chave] === '') delete corpo[chave];
  });
  return corpo;
}

const MENSAGENS_PUT_PACIENTE = {
  400: 'Confira os dados informados.',
  401: 'Sua sessão expirou. Entre novamente.',
  409: 'Este e-mail já está em uso por outro cadastro.',
};

export async function salvarPaciente(
  paciente: Paciente,
  { nome, email, telefone, dataNascimento }: { nome: string; email: string; telefone: string; dataNascimento: string },
  token: string | null,
) {
  await enviar(
    `/pacientes/${paciente.id}`,
    'PUT',
    corpoDoCadastro(paciente, { nome, email, telefone, data_nascimento: dataNascimento || undefined }),
    token,
    'Não foi possível salvar seus dados.',
    MENSAGENS_PUT_PACIENTE,
  );
}

// Não há rota própria de troca de senha: o PUT /pacientes/{id} troca a senha quando recebe "senha",
// mas o servidor não pede a senha atual. Por isso conferimos a atual entrando com ela antes e, depois,
// entramos com a nova para ter certeza de que foi aplicada.
export async function alterarSenha(paciente: Paciente, senhaAtual: string, senhaNova: string, token: string | null) {
  try {
    await realizarLogin(paciente.email, senhaAtual);
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : '';
    throw new Error(mensagem === 'E-mail ou senha incorretos.' ? 'A senha atual está incorreta.' : mensagem);
  }

  await enviar(
    `/pacientes/${paciente.id}`,
    'PUT',
    corpoDoCadastro(paciente, { senha: senhaNova }),
    token,
    'Não foi possível alterar a senha.',
    MENSAGENS_PUT_PACIENTE,
  );

  try {
    await realizarLogin(paciente.email, senhaNova);
  } catch {
    throw new Error('O servidor não aplicou a nova senha. Sua senha continua a mesma.');
  }
}

// ---------- Consultas ----------

const ROTULOS_STATUS: Record<string, string> = {
  AGENDADO: 'Aguardando',
  CONFIRMADO: 'Confirmado',
  CANCELADO: 'Cancelado',
  REALIZADO: 'Realizado',
};

export type ConsultaPaciente = {
  id: Id;
  codigo: string;
  idProfissional: Id | null;
  idDisponibilidade: Id | null;
  icone: string;
  nome: string;
  especialidade: string;
  crm: string;
  clinica: string;
  endereco: string;
  clinicaAtiva: boolean;
  especialidadeAtiva: boolean;
  dataISO: string;
  data: string;
  dataCompleta: string;
  hora: string;
  statusApi: string;
  status: string;
};

type Contexto = {
  profissionais: Map<string, ProfissionalCatalogo>;
  clinicas: Map<string, ClinicaCatalogo>;
  disponibilidades: Map<string, Disponibilidade>;
};

function montarConsulta(item: Bruto, { profissionais, clinicas, disponibilidades }: Contexto): ConsultaPaciente {
  const idProfissional = item.id_profissional ?? item.profissional?.id_profissional ?? null;
  const idDisponibilidade = item.id_disponibilidade ?? item.disponibilidade?.id_disponibilidade ?? null;
  const profissional = profissionais.get(String(idProfissional));
  const clinica = profissional ? clinicas.get(String(profissional.idClinica)) : undefined;
  const disponibilidade = disponibilidades.get(String(idDisponibilidade));

  const dataISO =
    lerData(item.data_consulta ?? item.data ?? item.data_agendamento ?? item.disponibilidade?.data) ||
    disponibilidade?.data ||
    '';
  const hora =
    lerHora(item.hora_consulta ?? item.hora_inicio ?? item.hora ?? item.horario ?? item.disponibilidade?.hora_inicio) ||
    disponibilidade?.horaInicio ||
    '';
  const statusApi = String(item.status || '').toUpperCase();
  const id = item.id_agendamento ?? item.id;
  const especialidade: string =
    item.especialidade_nome ?? item.nome_especialidade ?? profissional?.especialidade ?? 'Consulta';

  return {
    id,
    codigo: `AG-${String(id).padStart(5, '0')}`,
    idProfissional,
    idDisponibilidade,
    icone: iconeDaEspecialidade(especialidade),
    nome: profissional?.nome ?? item.profissional_nome ?? item.nome_profissional ?? 'Profissional',
    especialidade,
    crm: profissional?.crm ?? '',
    clinica: item.clinica_nome ?? item.nome_clinica ?? clinica?.nome ?? profissional?.clinicaNome ?? '',
    endereco: clinica?.endereco ?? '',
    // false quando o administrador desativou a clínica: reagendamento fica bloqueado
    clinicaAtiva: clinica ? clinica.ativo : true,
    // false quando o administrador desativou a especialidade
    especialidadeAtiva: profissional ? profissional.especialidadeAtiva !== false : true,
    dataISO,
    data: dataCurta(dataISO) || 'Data não informada',
    dataCompleta: dataCompleta(dataISO) || 'Data não informada',
    hora,
    statusApi,
    status: ROTULOS_STATUS[statusApi] ?? (item.status || 'Aguardando'),
  };
}

async function buscarAgendamentosPaciente(idPaciente: number, token: string | null): Promise<Bruto[]> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/agendamentos/paciente/${encodeURIComponent(idPaciente)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }
  if (!resposta.ok) {
    if (resposta.status === 401) throw new Error('Sua sessão não está autorizada.');
    if (resposta.status === 404) throw new Error('Paciente não encontrado.');
    throw new Error('Não foi possível carregar os agendamentos.');
  }
  return comoLista(await resposta.json());
}

// Consultas do paciente, já com nome do profissional, especialidade, clínica e endereço.
export async function carregarConsultasPaciente(
  idPaciente: number,
  token: string | null,
  catalogoPronto?: Catalogo | null,
): Promise<ConsultaPaciente[]> {
  let brutos: Bruto[];
  try {
    brutos = await buscarAgendamentosPaciente(idPaciente, token);
  } catch (erro) {
    // Se a rota do paciente responder 404, confere na lista geral antes de desistir
    if (!(erro instanceof Error) || erro.message !== 'Paciente não encontrado.') throw erro;
    brutos = comoLista(await buscar('/agendamentos', token)).filter(
      (a) => String(a.id_paciente ?? a.paciente?.id_paciente) === String(idPaciente),
    );
  }
  if (brutos.length === 0) return [];

  const catalogo = catalogoPronto ?? (await carregarCatalogo(token));
  const contexto: Contexto = {
    profissionais: new Map(catalogo.todosProfissionais.map((p) => [String(p.id), p])),
    clinicas: new Map(catalogo.todasClinicas.map((c) => [String(c.id), c])),
    disponibilidades: new Map(catalogo.disponibilidades.map((d) => [String(d.id), d])),
  };

  // Horário que não veio na lista geral (ex.: já reservado): busca um a um
  const semHorario = brutos.filter((item) => {
    const id = item.id_disponibilidade ?? item.disponibilidade?.id_disponibilidade;
    return id != null && !contexto.disponibilidades.has(String(id)) && !(item.data ?? item.disponibilidade?.data);
  });
  await Promise.all(
    semHorario.map(async (item) => {
      const id = item.id_disponibilidade ?? item.disponibilidade?.id_disponibilidade;
      try {
        contexto.disponibilidades.set(String(id), lerDisponibilidade(comoObjeto(await buscar(`/disponibilidades/${id}`, token))));
      } catch {
        // fica "Data não informada"
      }
    }),
  );

  return brutos.map((item) => montarConsulta(item, contexto));
}

// Reagendar: a API só permite mudar observação e status no PUT, então a troca é feita em duas etapas:
// 1) agenda o novo horário; 2) cancela o antigo. Se a etapa 1 falhar, nada muda.
export async function reagendarConsulta(
  consulta: ConsultaPaciente,
  idNovaDisponibilidade: Id,
  idPaciente: number,
  token: string | null,
) {
  await criarAgendamento(
    { idPaciente, idProfissional: consulta.idProfissional, idDisponibilidade: idNovaDisponibilidade },
    token,
  );

  try {
    await cancelarAgendamento(consulta.id, token);
  } catch {
    throw new Error(
      'O novo horário foi agendado, mas não foi possível cancelar o anterior. Cancele o agendamento antigo na lista.',
    );
  }
}

// ---------- Datas das consultas ----------

export function dataHoraConsulta(consulta: ConsultaPaciente): Date | null {
  if (!consulta.dataISO) return null;
  const [ano, mes, dia] = consulta.dataISO.split('-').map(Number);
  const [h, m] = (consulta.hora || '00:00').split(':').map(Number);
  const data = new Date(ano, mes - 1, dia, h || 0, m || 0);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function dataConsulta(consulta: ConsultaPaciente): Date | null {
  if (!consulta.dataISO) return null;
  const [ano, mes, dia] = consulta.dataISO.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  return Number.isNaN(data.getTime()) ? null : data;
}
