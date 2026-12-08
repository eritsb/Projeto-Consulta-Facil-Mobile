// Catálogo para agendar consultas: especialidades, clínicas, profissionais e horários livres.
// Tudo vem da API. As especialidades vêm do cadastro do administrador (especialidades.ts);
// especialidade desativada some do agendamento.

import { API_URL } from './config';
import { mapaDeEspecialidades } from './especialidades';
import { buscar, comoLista, comoObjeto, lerData, lerHora, semAcento, type Bruto } from './http';
import { formatarNomeProfissional, registroCompleto } from './profissional';

export type Id = number | string;

export type ProfissionalCatalogo = {
  id: Id;
  nome: string;
  idClinica: Id | null;
  especialidade: string | null;
  idEspecialidade: Id | null;
  crm: string;
  ativo: boolean;
  clinicaNome: string | null;
  especialidadeAtiva?: boolean;
};

export type ClinicaCatalogo = {
  id: Id;
  nome: string;
  endereco: string;
  telefone: string;
  ativo: boolean;
};

export type Disponibilidade = {
  id: Id;
  idProfissional: Id | null;
  data: string;
  horaInicio: string;
  horaFim: string;
  status: string;
};

export type Catalogo = {
  profissionais: ProfissionalCatalogo[];
  clinicas: ClinicaCatalogo[];
  todosProfissionais: ProfissionalCatalogo[];
  todasClinicas: ClinicaCatalogo[];
  disponibilidades: Disponibilidade[];
  falhas: string[];
};

export type EspecialidadeDoCatalogo = { nome: string; icone: string; livres: number };

// Ícone só decorativo, escolhido pelo nome da especialidade
const ICONES: [string, string][] = [
  ['cardio', '❤️'], ['ortoped', '🦴'], ['oftalmo', '👁️'], ['neuro', '🧠'], ['pediatr', '🧒'],
  ['dermat', '🔬'], ['geriat', '🩺'], ['odonto', '🦷'], ['pneumo', '🫁'], ['otorrino', '👂'],
  ['reumat', '🦵'], ['ginec', '🌸'], ['psiquiat', '🧠'], ['clinic', '🏥'], ['geral', '🏥'],
];

export function iconeDaEspecialidade(nome: unknown): string {
  const alvo = semAcento(nome);
  return ICONES.find(([trecho]) => alvo.includes(trecho))?.[1] ?? '🩺';
}

export function lerProfissional(item: Bruto): ProfissionalCatalogo {
  const idEspecialidade = item.id_especialidade ?? item.especialidade?.id_especialidade ?? null;
  const nomeEspecialidade =
    item.especialidade_nome ??
    item.nome_especialidade ??
    (typeof item.especialidade === 'string' ? item.especialidade : item.especialidade?.nome) ??
    null;

  return {
    id: item.id_profissional ?? item.id,
    nome: formatarNomeProfissional(item.nome ?? ''),
    idClinica: item.id_clinica ?? item.clinica?.id_clinica ?? null,
    especialidade: nomeEspecialidade,
    idEspecialidade,
    crm: registroCompleto(item.registro_profissional, item.conselho),
    ativo: item.ativo !== false && item.ativo !== 0,
    clinicaNome: item.clinica_nome ?? item.nome_clinica ?? item.clinica?.nome ?? null,
  };
}

export function lerClinica(item: Bruto): ClinicaCatalogo {
  return {
    id: item.id_clinica ?? item.id,
    nome: item.nome ?? '',
    endereco: item.endereco ?? '',
    telefone: item.telefone ?? '',
    ativo: item.ativo !== false && item.ativo !== 0,
  };
}

export function lerDisponibilidade(item: Bruto): Disponibilidade {
  return {
    id: item.id_disponibilidade ?? item.id,
    idProfissional: item.id_profissional ?? item.profissional?.id_profissional ?? null,
    data: lerData(item.data),
    horaInicio: lerHora(item.hora_inicio),
    horaFim: lerHora(item.hora_fim),
    status: String(item.status || '').toUpperCase(),
  };
}

async function buscarLista(caminho: string, token: string | null) {
  try {
    return { lista: comoLista(await buscar(caminho, token)), falhou: false };
  } catch {
    return { lista: [] as Bruto[], falhou: true };
  }
}

// Quando a lista de profissionais não traz o nome da especialidade, consulta o cadastro de cada um
export async function completarEspecialidades(profissionais: ProfissionalCatalogo[], token: string | null) {
  const faltando = profissionais.filter((p) => !p.especialidade && p.id != null).slice(0, 40);
  await Promise.all(
    faltando.map(async (p) => {
      try {
        const detalhe = lerProfissional(comoObjeto(await buscar(`/profissionais/${p.id}`, token)));
        p.especialidade = detalhe.especialidade;
        p.crm = p.crm || detalhe.crm;
      } catch {
        // continua sem o nome
      }
    }),
  );
  profissionais.forEach((p) => {
    if (!p.especialidade) {
      p.especialidade = p.idEspecialidade != null ? `Especialidade ${p.idEspecialidade}` : 'Clínica Geral';
    }
  });
}

// Profissionais, clínicas e horários, buscados juntos.
// "falhas" diz o que não pôde ser carregado, para a tela avisar em vez de mostrar uma lista vazia.
export async function carregarCatalogo(token: string | null): Promise<Catalogo> {
  const [profs, clins, disps, registro] = await Promise.all([
    buscarLista('/profissionais', token),
    buscarLista('/clinicas', token),
    buscarLista('/disponibilidades', token),
    mapaDeEspecialidades(token),
  ]);

  const todosProfissionais = profs.lista.map(lerProfissional).filter((p) => p.id != null);
  // Nome oficial da especialidade (cadastro do admin) e se ela está ativa
  todosProfissionais.forEach((p) => {
    const cadastro = registro.get(String(p.idEspecialidade));
    p.especialidadeAtiva = cadastro ? cadastro.ativo : true;
    if (cadastro) p.especialidade = cadastro.nome;
  });
  const todasClinicas = clins.lista.map(lerClinica).filter((c) => c.id != null);

  // Clínica desativada pelo administrador some do agendamento, com os profissionais dela.
  const idsClinicasInativas = new Set(todasClinicas.filter((c) => !c.ativo).map((c) => String(c.id)));
  const profissionais = todosProfissionais.filter(
    (p) =>
      p.ativo &&
      p.especialidadeAtiva &&
      !(p.idClinica != null && idsClinicasInativas.has(String(p.idClinica))),
  );
  await completarEspecialidades(profissionais, token);

  return {
    profissionais,
    clinicas: todasClinicas.filter((c) => c.ativo),
    // Listas completas, só para mostrar nomes em consultas que o paciente já tem
    todosProfissionais,
    todasClinicas,
    disponibilidades: disps.lista.map(lerDisponibilidade).filter((d) => d.id != null),
    falhas: [
      profs.falhou && 'profissionais',
      clins.falhou && 'clinicas',
      disps.falhou && 'horários',
    ].filter((f): f is string => Boolean(f)),
  };
}

function livreNoFuturo(d: Disponibilidade, hoje: string, agora: string): boolean {
  return d.status === 'DISPONIVEL' && Boolean(d.data) && (d.data > hoje || (d.data === hoje && d.horaInicio > agora));
}

const porDataHora = (a: Disponibilidade, b: Disponibilidade) =>
  `${a.data} ${a.horaInicio}`.localeCompare(`${b.data} ${b.horaInicio}`);

// Horários livres de um profissional, do mais próximo para o mais distante (só no futuro)
export function horariosLivres(disponibilidades: Disponibilidade[], idProfissional: Id, hoje: string, agora: string) {
  return disponibilidades
    .filter((d) => String(d.idProfissional) === String(idProfissional) && livreNoFuturo(d, hoje, agora))
    .sort(porDataHora);
}

// Primeiro horário livre entre vários profissionais (para "próximo horário" da clínica)
export function primeiroHorarioLivre(disponibilidades: Disponibilidade[], idsProfissionais: Id[], hoje: string, agora: string) {
  const ids = new Set(idsProfissionais.map(String));
  return disponibilidades
    .filter((d) => ids.has(String(d.idProfissional)) && livreNoFuturo(d, hoje, agora))
    .sort(porDataHora)[0];
}

// Busca de novo os horários de um profissional (para conferir antes de reservar)
export async function buscarHorariosDoProfissional(idProfissional: Id, token: string | null): Promise<Disponibilidade[]> {
  const dados = await buscar(`/disponibilidades/profissional/${idProfissional}`, token);
  return comoLista(dados).map((d) => lerDisponibilidade({ id_profissional: idProfissional, ...d }));
}

// POST /agendamentos { id_paciente, id_profissional, id_disponibilidade, id_triagem? }
export async function criarAgendamento(
  {
    idPaciente,
    idProfissional,
    idDisponibilidade,
    idTriagem,
  }: { idPaciente: Id; idProfissional: Id | null; idDisponibilidade: Id; idTriagem?: Id | null },
  token: string | null,
): Promise<Bruto> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/agendamentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        id_paciente: idPaciente,
        id_profissional: idProfissional,
        id_disponibilidade: idDisponibilidade,
        // Liga a consulta à pré-triagem que recomendou a especialidade
        ...(idTriagem != null && idTriagem !== '' ? { id_triagem: idTriagem } : {}),
      }),
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }

  if (!resposta.ok) {
    // O vínculo com a pré-triagem é um extra: se o backend recusar só por causa
    // dela (já ligada a outra consulta, não encontrada ou de outro paciente),
    // agenda de novo sem o vínculo em vez de bloquear o paciente.
    if (idTriagem != null && idTriagem !== '') {
      const erro = await resposta
        .clone()
        .json()
        .then((corpo: Bruto) => String(corpo?.erro ?? corpo?.message ?? ''))
        .catch(() => '');
      if (/triagem/i.test(erro)) {
        return criarAgendamento({ idPaciente, idProfissional, idDisponibilidade }, token);
      }
    }
    const mensagens: Record<number, string> = {
      400: 'Não foi possível agendar com os dados informados.',
      401: 'Sua sessão expirou. Entre novamente.',
      403: 'Sua conta não tem permissão para agendar.',
      404: 'Esse horário não existe mais. Escolha outro.',
      409: 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.',
    };
    throw new Error(mensagens[resposta.status] ?? 'Não foi possível concluir o agendamento. Tente novamente.');
  }

  try {
    return (await resposta.json()) as Bruto;
  } catch {
    return {};
  }
}

// Especialidades que existem no sistema (as dos profissionais cadastrados), com quantos horários livres têm.
export function especialidadesDoCatalogo(catalogo: Catalogo, hoje: string, agora: string): EspecialidadeDoCatalogo[] {
  const grupos = new Map<string, { nome: string; ids: Id[] }>();
  catalogo.profissionais.forEach((p) => {
    const nome = p.especialidade ?? 'Clínica Geral';
    const grupo = grupos.get(nome) ?? { nome, ids: [] };
    grupo.ids.push(p.id);
    grupos.set(nome, grupo);
  });

  return [...grupos.values()]
    .map((g) => ({
      nome: g.nome,
      icone: iconeDaEspecialidade(g.nome),
      livres: catalogo.disponibilidades.filter(
        (d) => g.ids.some((id) => String(id) === String(d.idProfissional)) && livreNoFuturo(d, hoje, agora),
      ).length,
    }))
    .sort((a, b) => b.livres - a.livres || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function mesmaEspecialidade(a: unknown, b: unknown): boolean {
  return semAcento(a) === semAcento(b);
}
