// Clínicas no painel do administrador (Bearer JWT):
//   GET  /clinicas            lista
//   POST /clinicas            obrigatórios: nome, cnpj, endereco. Opcionais: telefone, email, horario_funcionamento, ativo
//   PUT  /clinicas/{id}       atualiza (enviamos o cadastro completo)
//
//   - Não existe campo "bairro": ele é guardado dentro do endereço, como "Rua, número - Bairro".
//   - As especialidades da clínica são as dos profissionais dela (só leitura).
//   - Ativar/desativar é um PUT com "ativo"; depois conferimos se o servidor realmente mudou.

import { formatarCnpj, somenteDigitos } from './formatos';
import { buscar, comoLista, enviar, type Bruto } from './http';

export { formatarCnpj };

const SEPARADOR_BAIRRO = ' - ';

function separarEndereco(endereco: unknown) {
  const texto = String(endereco ?? '');
  const posicao = texto.lastIndexOf(SEPARADOR_BAIRRO);
  if (posicao === -1) return { rua: texto, bairro: '' };
  return { rua: texto.slice(0, posicao), bairro: texto.slice(posicao + SEPARADOR_BAIRRO.length) };
}

export function juntarEndereco(rua: string, bairro: string) {
  const r = rua.trim();
  const b = bairro.trim();
  return b ? `${r}${SEPARADOR_BAIRRO}${b}` : r;
}

function nomeEspecialidade(profissional: Bruto): string | null {
  return (
    profissional.especialidade_nome ??
    profissional.nome_especialidade ??
    (typeof profissional.especialidade === 'string' ? profissional.especialidade : profissional.especialidade?.nome) ??
    null
  );
}

export type ClinicaAdmin = {
  id: number | string;
  nome: string;
  cnpj: string;
  endereco: string;
  bairro: string;
  telefone: string;
  email: string;
  horario: string;
  ativo: boolean;
  especialidades: string[];
};

export type FormularioClinica = Omit<ClinicaAdmin, 'id' | 'especialidades'> & { id: number | string | null };

export function lerClinicaAdmin(item: Bruto, profissionais: Bruto[] = []): ClinicaAdmin {
  const id = item.id_clinica ?? item.id;
  const { rua, bairro } = separarEndereco(item.endereco);
  const especialidades = [
    ...new Set(
      profissionais
        .filter((p) => String(p.id_clinica ?? p.clinica?.id_clinica) === String(id))
        .map(nomeEspecialidade)
        .filter((n): n is string => Boolean(n)),
    ),
  ];

  return {
    id,
    nome: item.nome ?? '',
    cnpj: somenteDigitos(item.cnpj),
    endereco: rua,
    bairro,
    telefone: item.telefone ?? '',
    email: item.email ?? '',
    horario: item.horario_funcionamento ?? '',
    ativo: item.ativo !== false && item.ativo !== 0 && item.ativo !== 'false',
    especialidades,
  };
}

export async function carregarClinicasAdmin(token: string | null): Promise<ClinicaAdmin[]> {
  const clinicas = comoLista(await buscar('/clinicas', token));
  let profissionais: Bruto[] = [];
  try {
    profissionais = comoLista(await buscar('/profissionais', token));
  } catch {
    // sem as especialidades, a lista continua funcionando
  }
  return clinicas
    .map((item) => lerClinicaAdmin(item, profissionais))
    .filter((c) => c.id != null)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const MENSAGENS = {
  400: 'Confira os dados informados. Algum campo está inválido.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Sua conta não tem permissão para alterar clínicas.',
  404: 'Essa clínica não existe mais. Atualize a lista.',
  409: 'Já existe uma clínica com esse CNPJ.',
};

function corpoDaClinica(dados: FormularioClinica): Bruto {
  const corpo: Bruto = {
    nome: dados.nome.trim(),
    cnpj: somenteDigitos(dados.cnpj),
    endereco: juntarEndereco(dados.endereco, dados.bairro),
    ativo: dados.ativo,
  };
  // Opcionais vazios não são enviados no cadastro; na edição vão vazios, para poder limpar
  if (dados.telefone.trim() || dados.id != null) corpo.telefone = dados.telefone.trim();
  if (dados.email.trim() || dados.id != null) corpo.email = dados.email.trim();
  if (dados.horario.trim() || dados.id != null) corpo.horario_funcionamento = dados.horario.trim();
  return corpo;
}

export function salvarClinica(dados: FormularioClinica, token: string | null) {
  const editando = dados.id != null;
  return enviar(
    editando ? `/clinicas/${dados.id}` : '/clinicas',
    editando ? 'PUT' : 'POST',
    corpoDaClinica(dados),
    token,
    editando ? 'Não foi possível salvar as alterações.' : 'Não foi possível cadastrar a clínica.',
    MENSAGENS,
  );
}

// Ativa ou desativa e confere no servidor se o status realmente mudou.
export async function alterarStatusClinica(clinica: ClinicaAdmin, ativo: boolean, token: string | null) {
  await enviar(
    `/clinicas/${clinica.id}`,
    'PUT',
    corpoDaClinica({ ...clinica, ativo }),
    token,
    ativo ? 'Não foi possível ativar a clínica.' : 'Não foi possível desativar a clínica.',
    MENSAGENS,
  );

  const atualizada = (await carregarClinicasAdmin(token)).find((c) => String(c.id) === String(clinica.id));
  if (!atualizada || atualizada.ativo !== ativo) {
    throw new Error('O servidor não aplicou a mudança de status. Atualize a lista e tente de novo.');
  }
}
