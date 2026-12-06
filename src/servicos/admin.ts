// Dados do painel do administrador (todas GET, com Bearer JWT):
//   /auth/perfil, /clinicas, /profissionais, /pacientes, /administradores, /agendamentos, /disponibilidades
//
// A API NÃO tem rotas de estatísticas, relatórios nem log de atividades. Por isso:
//   - os totais são contagens das listas;
//   - "Usuários" = pacientes + profissionais + administradores;
//   - "Atividade recente" é montada a partir de registros que tragam data de cadastro;
//   - o relatório (.xlsx) é gerado aqui no aparelho a partir dos agendamentos.

import { strToU8, zipSync } from 'fflate';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Usuario } from './autenticacao';
import { dataLocal, paraISO } from './datas';
import { carregarEspecialidades, type Especialidade } from './especialidades';
import { buscar, comoLista, comoObjeto, lerData, lerHora, type Bruto } from './http';
import { formatarNomeProfissional } from './profissional';

const CAMPOS_DATA_CRIACAO = ['data_cadastro', 'created_at', 'createdAt', 'data_criacao', 'criado_em', 'data_agendamento'];

function lerMomento(item: Bruto): Date | null {
  for (const campo of CAMPOS_DATA_CRIACAO) {
    const valor = item[campo];
    if (typeof valor === 'string' && valor) {
      const momento =
        valor.length === 10 ? dataLocal(valor) : new Date(valor);
      if (!Number.isNaN(momento.getTime())) return momento;
    }
  }
  return null;
}

const ativo = (item: Bruto) => item.ativo !== false && item.ativo !== 0;

async function tentar(caminho: string, token: string | null) {
  try {
    return { lista: comoLista(await buscar(caminho, token)), falhou: false };
  } catch {
    return { lista: [] as Bruto[], falhou: true };
  }
}

export type BaseAdmin = {
  nomeAdmin: string;
  clinicas: Bruto[];
  profissionais: Bruto[];
  pacientes: Bruto[];
  administradores: Bruto[];
  cadastroEspecialidades: Especialidade[] | null;
  agendamentos: Bruto[];
  disponibilidades: Bruto[];
  falhas: string[];
};

export const TOTAL_FONTES = 6;

// Busca tudo o que o painel e o relatório precisam, em paralelo.
export async function carregarBaseAdmin(usuario: Usuario): Promise<BaseAdmin> {
  const token = usuario.token;
  const [clinicas, profissionais, pacientes, administradores, agendamentos, disponibilidades] = await Promise.all([
    tentar('/clinicas', token),
    tentar('/profissionais', token),
    tentar('/pacientes', token),
    tentar('/administradores', token),
    tentar('/agendamentos', token),
    tentar('/disponibilidades', token),
  ]);

  // Cadastro de especialidades; se a consulta falhar, contamos pelos profissionais
  let cadastroEspecialidades: Especialidade[] | null = null;
  try {
    cadastroEspecialidades = await carregarEspecialidades(token);
  } catch {
    // mantém a contagem pelos profissionais
  }

  let nomeAdmin: string = usuario.nome ?? usuario.name ?? '';
  if (!nomeAdmin) {
    try {
      const perfil = comoObjeto(await buscar('/auth/perfil', token));
      nomeAdmin = perfil.nome ?? perfil.name ?? '';
    } catch {
      // segue sem o nome
    }
  }

  const falhas = Object.entries({ clinicas, profissionais, pacientes, administradores, agendamentos, disponibilidades })
    .filter(([, r]) => r.falhou)
    .map(([nome]) => nome);

  return {
    nomeAdmin,
    clinicas: clinicas.lista,
    profissionais: profissionais.lista,
    pacientes: pacientes.lista,
    administradores: administradores.lista,
    cadastroEspecialidades,
    agendamentos: agendamentos.lista,
    disponibilidades: disponibilidades.lista,
    falhas,
  };
}

// ---------- Leitura dos registros ----------

function nomeEspecialidade(profissional: Bruto): string | null {
  return (
    profissional.especialidade_nome ??
    profissional.nome_especialidade ??
    (typeof profissional.especialidade === 'string' ? profissional.especialidade : profissional.especialidade?.nome) ??
    null
  );
}

function idEspecialidade(profissional: Bruto) {
  return profissional.id_especialidade ?? profissional.especialidade?.id_especialidade ?? null;
}

// Agendamento + horário + nomes, pronto para contar e exportar
function montarAgendamentos(base: BaseAdmin) {
  const horarios = new Map(base.disponibilidades.map((d) => [String(d.id_disponibilidade ?? d.id), d]));
  const profissionais = new Map(base.profissionais.map((p) => [String(p.id_profissional ?? p.id), p]));
  const pacientes = new Map(base.pacientes.map((p) => [String(p.id_paciente ?? p.id), p]));
  const clinicas = new Map(base.clinicas.map((c) => [String(c.id_clinica ?? c.id), c]));

  return base.agendamentos.map((item) => {
    const id = item.id_agendamento ?? item.id;
    const horario = horarios.get(String(item.id_disponibilidade ?? item.disponibilidade?.id_disponibilidade));
    const profissional = profissionais.get(String(item.id_profissional ?? item.profissional?.id_profissional));
    const paciente = pacientes.get(String(item.id_paciente ?? item.paciente?.id_paciente));
    const clinica = profissional
      ? clinicas.get(String(profissional.id_clinica ?? profissional.clinica?.id_clinica))
      : undefined;

    return {
      id,
      data: lerData(item.data ?? item.disponibilidade?.data ?? horario?.data ?? ''),
      hora: lerHora(item.hora_inicio ?? item.disponibilidade?.hora_inicio ?? horario?.hora_inicio ?? ''),
      status: String(item.status || '').toUpperCase(),
      paciente: (paciente?.nome ?? item.paciente_nome ?? item.nome_paciente ?? item.paciente?.nome ?? '') as string,
      profissional: formatarNomeProfissional(
        profissional?.nome ?? item.profissional_nome ?? item.nome_profissional ?? item.profissional?.nome ?? '',
      ),
      especialidade: ((profissional && nomeEspecialidade(profissional)) ?? item.especialidade_nome ?? '') as string,
      clinica: (clinica?.nome ?? item.clinica_nome ?? item.nome_clinica ?? '') as string,
      observacao: (item.observacao ?? '') as string,
      momento: lerMomento(item),
    };
  });
}

// ---------- Números do painel ----------

export type TotaisAdmin = {
  clinicas: number | null;
  profissionais: number | null;
  especialidades: number | null;
  usuarios: number | null;
};

export function calcularPainelAdmin(base: BaseAdmin): { totais: TotaisAdmin } {
  const clinicas = base.clinicas.filter(ativo);
  const profissionais = base.profissionais.filter(ativo);

  const especialidades = new Set(
    profissionais.map((p) => nomeEspecialidade(p) ?? idEspecialidade(p)).filter((v) => v != null && v !== ''),
  );

  // Só mostramos o total de usuários quando as três listas foram carregadas
  const usuariosCompletos = !['pacientes', 'profissionais', 'administradores'].some((n) => base.falhas.includes(n));

  return {
    totais: {
      clinicas: base.falhas.includes('clinicas') ? null : clinicas.length,
      profissionais: base.falhas.includes('profissionais') ? null : profissionais.length,
      especialidades: base.cadastroEspecialidades
        ? base.cadastroEspecialidades.filter((e) => e.ativo).length
        : base.falhas.includes('profissionais')
          ? null
          : especialidades.size,
      usuarios: usuariosCompletos
        ? base.pacientes.length + base.profissionais.length + base.administradores.length
        : null,
    },
  };
}

// ---------- Atividade recente ----------

function rotuloTempo(momento: Date, agora: Date): string {
  const minutos = Math.floor((agora.getTime() - momento.getTime()) / 60000);
  if (minutos < 60) return 'Agora';
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas}h atrás`;
  const dias = Math.round((dataLocal(paraISO(agora)).getTime() - dataLocal(paraISO(momento)).getTime()) / 86400000);
  if (dias === 1) return 'Ontem';
  if (dias < 30) return `${dias} dias`;
  return `${String(momento.getDate()).padStart(2, '0')}/${String(momento.getMonth() + 1).padStart(2, '0')}/${momento.getFullYear()}`;
}

export type Atividade = {
  chave: string;
  titulo: string;
  detalhe: string;
  icone: string;
  tempo: string;
  cor: 'verde' | 'azul' | 'cinza';
};

export function montarAtividades(base: BaseAdmin, agora = new Date(), limite = 6): Atividade[] {
  type Evento = { chave: string; titulo: string; detalhe: string; icone: string; momento: Date | null; id: number };
  const eventos: Evento[] = [];

  const adicionar = (lista: Bruto[], idCampo: string, titulo: string, detalhe: (item: Bruto) => string, icone: string) => {
    lista.forEach((item) => {
      const id = Number(item[idCampo] ?? item.id);
      eventos.push({
        chave: `${idCampo}-${id}`,
        titulo,
        detalhe: detalhe(item),
        icone,
        momento: lerMomento(item),
        id: Number.isFinite(id) ? id : 0,
      });
    });
  };

  adicionar(base.clinicas, 'id_clinica', 'Nova clínica cadastrada', (c) => c.nome ?? '', '🏥');
  adicionar(
    base.profissionais,
    'id_profissional',
    'Novo profissional cadastrado',
    (p) => [formatarNomeProfissional(p.nome ?? ''), nomeEspecialidade(p)].filter(Boolean).join(' — '),
    '🧑‍⚕️',
  );
  adicionar(base.pacientes, 'id_paciente', 'Novo usuário cadastrado', (p) => (p.nome ? `${p.nome} — Paciente` : 'Paciente'), '👤');

  montarAgendamentos(base).forEach((a) => {
    const cancelado = a.status === 'CANCELADO';
    eventos.push({
      chave: `agendamento-${a.id}`,
      titulo: cancelado ? 'Agendamento cancelado' : 'Novo agendamento',
      detalhe: [a.paciente, a.profissional].filter(Boolean).join(' com '),
      icone: cancelado ? '❌' : '📅',
      momento: a.momento,
      id: Number(a.id) || 0,
    });
  });

  // Quem tem data vem primeiro (do mais novo ao mais antigo); quem não tem, pelo maior id, no máximo 2 por tipo
  const comData = eventos
    .filter((e) => e.momento)
    .sort((a, b) => b.momento!.getTime() - a.momento!.getTime());
  const contagem: Record<string, number> = {};
  const semData = eventos
    .filter((e) => !e.momento)
    .sort((a, b) => b.id - a.id)
    .filter((e) => {
      contagem[e.titulo] = (contagem[e.titulo] ?? 0) + 1;
      return contagem[e.titulo] <= 2;
    });

  return [...comData, ...semData].slice(0, limite).map((e) => {
    const horas = e.momento ? (agora.getTime() - e.momento.getTime()) / 3600000 : null;
    return {
      chave: e.chave,
      titulo: e.titulo,
      detalhe: e.detalhe,
      icone: e.icone,
      tempo: e.momento ? rotuloTempo(e.momento, agora) : '',
      cor: horas == null ? 'cinza' : horas < 24 ? 'verde' : horas < 72 ? 'azul' : 'cinza',
    };
  });
}

// ---------- Relatório (planilha .xlsx) ----------

export const STATUS_ROTULOS: Record<string, string> = {
  AGENDADO: 'Aguardando',
  CONFIRMADO: 'Confirmado',
  CANCELADO: 'Cancelado',
  REALIZADO: 'Realizado',
};

function dataBr(iso: string) {
  return iso ? iso.split('-').reverse().join('/') : '';
}

// Período de cada opção do modal. "personalizado" começa igual a "este mês".
export function periodoPadrao(tipo: string, hoje = paraISO(new Date())) {
  if (tipo === '7') {
    const inicio = dataLocal(hoje);
    inicio.setDate(inicio.getDate() - 6);
    return { inicio: paraISO(inicio), fim: hoje };
  }
  return { inicio: `${hoje.slice(0, 8)}01`, fim: hoje };
}

// Planilha .xlsx com os agendamentos cujo horário cai entre inicio e fim.
// .xlsx e não CSV: no CSV o acento aparece quebrado em alguns aplicativos do celular.
export function gerarRelatorioXlsx(base: BaseAdmin, inicio: string, fim: string) {
  const linhas = montarAgendamentos(base)
    .filter((a) => a.data && a.data >= inicio && a.data <= fim)
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));

  const cabecalho = ['Código', 'Data', 'Hora', 'Status', 'Paciente', 'Profissional', 'Especialidade', 'Clínica', 'Observação'];
  const corpo = linhas.map((a) => [
    `AG-${String(a.id).padStart(5, '0')}`,
    dataBr(a.data),
    a.hora,
    STATUS_ROTULOS[a.status] ?? a.status,
    a.paciente,
    a.profissional,
    a.especialidade,
    a.clinica,
    a.observacao,
  ]);

  return { arquivo: montarXlsx([cabecalho, ...corpo]), total: linhas.length };
}

const escaparXml = (v: unknown) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function letraDaColuna(i: number) {
  return String.fromCharCode(65 + i);
}

function montarXlsx(matriz: string[][]): Uint8Array {
  const linhasXml = matriz
    .map((linha, r) => {
      const celulas = linha
        .map(
          (v, c) =>
            `<c r="${letraDaColuna(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${escaparXml(v)}</t></is></c>`,
        )
        .join('');
      return `<row r="${r + 1}">${celulas}</row>`;
    })
    .join('');
  const larguras = [12, 12, 8, 14, 26, 26, 20, 26, 36];
  const colunas = larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const arquivos: Record<string, string> = {
    '[Content_Types].xml': `${cab}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${cab}<workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Agendamentos" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${cab}<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${cab}<worksheet xmlns="${ns}"><cols>${colunas}</cols><sheetData>${linhasXml}</sheetData></worksheet>`,
  };
  const entradas: Record<string, Uint8Array> = {};
  for (const [nome, texto] of Object.entries(arquivos)) entradas[nome] = strToU8(texto);
  return zipSync(entradas);
}

export function nomeDoRelatorio(inicio: string, fim: string) {
  return `relatorio-consulta-facil_${inicio}_a_${fim}.xlsx`;
}

// Grava a planilha no aparelho e abre o menu de compartilhar (salvar, enviar por e-mail, WhatsApp...)
export async function compartilharArquivo(nome: string, conteudo: Uint8Array) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este aparelho não permite compartilhar arquivos.');
  }
  const arquivo = new File(Paths.cache, nome);
  arquivo.create({ overwrite: true });
  arquivo.write(conteudo);
  await Sharing.shareAsync(arquivo.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: 'Relatório Consulta Fácil',
  });
}
