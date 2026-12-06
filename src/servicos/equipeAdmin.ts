// Equipe (profissionais) no painel do administrador (Bearer JWT):
//   GET  /profissionais        lista
//   POST /profissionais        obrigatórios: nome, cpf, conselho, registro_profissional, id_clinica,
//                              id_especialidade, email e senha (mínimo 8). Opcionais: telefone, ativo.
//   PUT  /profissionais/{id}   atualização parcial. "senha" só é trocada se vier preenchida.
//   GET  /disponibilidades/profissional/{id}, POST /disponibilidades, DELETE /disponibilidades/{id}
//
// A API guarda disponibilidade por DATA, não por dia da semana. A grade Seg a Sáb vale para as
// próximas HORIZONTE_DIAS: ativar um horário cria um registro em cada data daquele dia da semana, e
// desativar exclui os registros livres. Horários já reservados nunca são alterados nem excluídos.

import {
  buscarHorariosDoProfissional,
  completarEspecialidades,
  lerClinica,
  lerProfissional,
  type ClinicaCatalogo,
  type Disponibilidade,
  type ProfissionalCatalogo,
} from './catalogo';
import { dataLocal, paraISO } from './datas';
import { aplicarAlteracao, type Plano } from './disponibilidade';
import { carregarEspecialidades, type Especialidade } from './especialidades';
import { somenteDigitos } from './formatos';
import { buscar, comoLista, enviar, type Bruto } from './http';

export { iniciaisDoNome } from './profissional';

export const CONSELHOS_COMUNS = ['CRM-PE', 'CRO-PE', 'COREN-PE', 'CREFITO-PE'];
export const TAMANHO_MINIMO_SENHA = 8;

export type ProfissionalAdmin = ProfissionalCatalogo & {
  nomeCadastro: string;
  cpf: string;
  conselho: string;
  registro: string;
  telefone: string;
  email: string;
  clinicaNome: string;
};

function lerProfissionalAdmin(item: Bruto, clinicas: ClinicaCatalogo[]): ProfissionalAdmin {
  const base = lerProfissional(item);
  const clinica = clinicas.find((c) => String(c.id) === String(base.idClinica));
  return {
    ...base,
    nomeCadastro: item.nome ?? '',
    cpf: somenteDigitos(item.cpf),
    conselho: item.conselho ?? '',
    registro: item.registro_profissional ?? '',
    telefone: item.telefone ?? '',
    email: item.email ?? '',
    clinicaNome: clinica?.nome ?? base.clinicaNome ?? '',
  };
}

export type DadosEquipe = {
  profissionais: ProfissionalAdmin[];
  clinicas: ClinicaCatalogo[];
  especialidades: Especialidade[];
};

// Mostra todos os profissionais, inclusive os inativos (o paciente é que só vê os ativos).
export async function carregarEquipe(token: string | null): Promise<DadosEquipe> {
  const profissionais = comoLista(await buscar('/profissionais', token));
  let clinicas: ClinicaCatalogo[] = [];
  try {
    clinicas = comoLista(await buscar('/clinicas', token)).map(lerClinica).filter((c) => c.id != null);
  } catch {
    // sem a lista de clínicas, o campo "Clínica vinculada" fica vazio
  }

  // As opções do campo Especialidade vêm do cadastro. Se ele não carregar, a tela avisa.
  const especialidades = (await carregarEspecialidades(token)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const nomesCadastro = new Map(especialidades.map((e) => [String(e.id), e.nome]));

  const lista = profissionais.map((item) => lerProfissionalAdmin(item, clinicas)).filter((p) => p.id != null);
  await completarEspecialidades(lista, token);
  lista.forEach((p) => {
    const nome = nomesCadastro.get(String(p.idEspecialidade));
    if (nome) p.especialidade = nome;
  });

  lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { profissionais: lista, clinicas, especialidades };
}

// ---------- Cadastro e edição ----------

const MENSAGENS = {
  400: 'Confira os dados informados. Algum campo está inválido.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Sua conta não tem permissão para alterar profissionais.',
  404: 'Esse profissional não existe mais. Atualize a lista.',
  409: 'Já existe um profissional com esses dados.',
};

export type FormularioProfissional = {
  id: number | string | null;
  nome: string;
  cpf: string;
  conselho: string;
  registro: string;
  especialidade: string;
  telefone: string;
  email: string;
  senha: string;
  idClinica: string;
  ativo: boolean;
};

function corpoDoProfissional(dados: FormularioProfissional): Bruto {
  const corpo: Bruto = {
    id_clinica: Number(dados.idClinica),
    id_especialidade: Number(dados.especialidade),
    nome: dados.nome.trim(),
    cpf: somenteDigitos(dados.cpf),
    registro_profissional: dados.registro.trim(),
    conselho: dados.conselho.trim(),
    email: dados.email.trim(),
    // Telefone vazio limpa o que existia (o servidor grava nulo)
    telefone: dados.telefone.trim(),
    ativo: Boolean(dados.ativo),
  };
  // No cadastro a senha é obrigatória; na edição só é enviada se o administrador digitou uma nova
  if (dados.senha) corpo.senha = dados.senha;
  return corpo;
}

export async function salvarProfissional(dados: FormularioProfissional, token: string | null) {
  const editando = dados.id != null;
  await enviar(
    editando ? `/profissionais/${dados.id}` : '/profissionais',
    editando ? 'PUT' : 'POST',
    corpoDoProfissional(dados),
    token,
    editando ? 'Não foi possível salvar as alterações.' : 'Não foi possível cadastrar o profissional.',
    MENSAGENS,
  );
}

// ---------- Grade de disponibilidade (Seg a Sáb) ----------

export const DIAS_DA_GRADE = [
  { numero: 1, rotulo: 'Seg' },
  { numero: 2, rotulo: 'Ter' },
  { numero: 3, rotulo: 'Qua' },
  { numero: 4, rotulo: 'Qui' },
  { numero: 5, rotulo: 'Sex' },
  { numero: 6, rotulo: 'Sáb' },
];

function horariosEntre(inicio: number, fim: number) {
  const lista: string[] = [];
  for (let m = inicio * 60; m < fim * 60; m += 30) {
    lista.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return lista;
}

// Manhã 07:00 a 10:30 e tarde 14:00 a 16:30
export const HORARIOS_DA_GRADE = [...horariosEntre(7, 11), ...horariosEntre(14, 17)];

export const HORIZONTE_DIAS = 28;

export const chaveDaCelula = (dia: number, hora: string) => `${dia}|${hora}`;

function datasDoHorizonte(hoje: string) {
  const datas: string[] = [];
  const inicio = dataLocal(hoje);
  for (let i = 0; i < HORIZONTE_DIAS; i++) {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    datas.push(paraISO(d));
  }
  return datas;
}

function horaAgoraTexto(agora: Date) {
  return `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
}

export type Grade = { ativas: Set<string>; reservadas: Set<string>; registros: Disponibilidade[] };

// Estado atual da grade: quais células têm horário cadastrado nas próximas semanas.
export async function carregarGrade(idProfissional: number | string, token: string | null, agora = new Date()): Promise<Grade> {
  const hoje = paraISO(agora);
  const datas = datasDoHorizonte(hoje);
  const fim = datas[datas.length - 1];
  const todos = await buscarHorariosDoProfissional(idProfissional, token);
  const noPeriodo = todos.filter((d) => d.data >= hoje && d.data <= fim && HORARIOS_DA_GRADE.includes(d.horaInicio));

  const ativas = new Set<string>();
  const reservadas = new Set<string>();
  noPeriodo.forEach((d) => {
    const dia = dataLocal(d.data).getDay();
    if (dia === 0) return;
    if (d.status === 'DISPONIVEL' || d.status === 'RESERVADO') ativas.add(chaveDaCelula(dia, d.horaInicio));
    if (d.status === 'RESERVADO') reservadas.add(chaveDaCelula(dia, d.horaInicio));
  });
  return { ativas, reservadas, registros: noPeriodo };
}

// O que criar e excluir para sair do estado "inicial" e chegar ao "desejado".
export function planejarGrade(
  registros: Disponibilidade[],
  inicial: Set<string>,
  desejado: Set<string>,
  agora = new Date(),
): Plano & { mantidasPorReserva: number } {
  const hoje = paraISO(agora);
  const horaAgora = horaAgoraTexto(agora);
  const datas = datasDoHorizonte(hoje);
  const criar: Plano['criar'] = [];
  const excluir: Plano['excluir'] = [];
  let mantidasPorReserva = 0;

  const celulas = new Set([...inicial, ...desejado]);
  celulas.forEach((celula) => {
    const antes = inicial.has(celula);
    const depois = desejado.has(celula);
    if (antes === depois) return;

    const [dia, hora] = celula.split('|');
    const numero = Number(dia);
    const doDia = registros.filter((d) => dataLocal(d.data).getDay() === numero && d.horaInicio === hora);

    if (depois) {
      const existentes = new Set(doDia.map((d) => d.data));
      datas
        .filter((data) => dataLocal(data).getDay() === numero && !existentes.has(data) && (data > hoje || hora > horaAgora))
        .forEach((data) => {
          const [h, m] = hora.split(':').map(Number);
          const fimMin = h * 60 + m + 30;
          const horaFim = `${String(Math.floor(fimMin / 60)).padStart(2, '0')}:${String(fimMin % 60).padStart(2, '0')}`;
          criar.push({ data, horaInicio: hora, horaFim });
        });
    } else {
      doDia.filter((d) => d.status === 'DISPONIVEL').forEach((d) => excluir.push(d.id));
      if (doDia.some((d) => d.status === 'RESERVADO')) mantidasPorReserva += 1;
    }
  });

  return { criar, excluir, mantidasPorReserva };
}

export function aplicarGrade(plano: Plano, idProfissional: number | string, token: string | null) {
  return aplicarAlteracao(plano, idProfissional, token);
}
