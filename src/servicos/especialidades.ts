// Especialidades cadastradas pelo administrador. Rotas do back end (Bearer JWT):
//   GET  /especialidades        -> [{ id_especialidade, nome, descricao, ativo }]
//   POST /especialidades        corpo { nome, descricao, ativo } (409 se o nome já existe)
//   PUT  /especialidades/{id}   corpo { nome, descricao, ativo }
// O app não exclui: desativa, que é o que esconde a especialidade do paciente.

import { API_URL } from './config';
import { comoLista, enviar, type Bruto } from './http';

export const TAMANHO_MAXIMO_NOME = 100;

export type Especialidade = {
  id: number | string;
  nome: string;
  descricao: string;
  ativo: boolean;
};

export function lerEspecialidade(item: Bruto): Especialidade {
  return {
    id: item.id_especialidade ?? item.id,
    nome: String(item.nome ?? '').trim(),
    descricao: item.descricao ?? '',
    ativo: item.ativo !== false && item.ativo !== 0 && item.ativo !== 'false',
  };
}

// Lista completa (ativas e inativas). Falhas de rede, de sessão ou do servidor são lançadas.
export async function carregarEspecialidades(token: string | null | undefined): Promise<Especialidade[]> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/especialidades`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }
  if (!resposta.ok) throw new Error('Não foi possível carregar as especialidades.');

  const dados = await resposta.json().catch(() => []);
  return comoLista(dados)
    .map(lerEspecialidade)
    .filter((e) => e.id != null && e.nome);
}

// Mapa id -> especialidade para quem só precisa dos nomes (telas do paciente e do profissional).
// Se a consulta falhar, o mapa fica vazio e cada tela usa o nome que veio no próprio profissional.
export async function mapaDeEspecialidades(
  token: string | null | undefined,
): Promise<Map<string, Especialidade>> {
  try {
    const lista = await carregarEspecialidades(token);
    return new Map(lista.map((e) => [String(e.id), e]));
  } catch {
    return new Map();
  }
}

const MENSAGENS = {
  400: 'Confira os dados informados. Algum campo está inválido.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Sua conta não tem permissão para alterar especialidades.',
  404: 'Essa especialidade não existe mais. Atualize a lista.',
  409: 'Já existe uma especialidade com esse nome.',
};

export type FormularioEspecialidade = {
  id: number | string | null;
  nome: string;
  descricao: string;
  ativo: boolean;
};

export function salvarEspecialidade(dados: FormularioEspecialidade, token: string | null | undefined) {
  const editando = dados.id != null;
  return enviar(
    editando ? `/especialidades/${dados.id}` : '/especialidades',
    editando ? 'PUT' : 'POST',
    { nome: dados.nome.trim(), descricao: dados.descricao.trim(), ativo: Boolean(dados.ativo) },
    token,
    editando ? 'Não foi possível salvar as alterações.' : 'Não foi possível cadastrar a especialidade.',
    MENSAGENS,
  );
}
