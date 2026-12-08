// Pré-triagem com IA: chat do assistente, análise estruturada, histórico e transcrição de áudio.
// Endpoints (Projeto-Consulta-Facil-Backend):
//   POST /triagens/chat      { mensagem, historico[] }       -> { resposta, especialidade, confianca, justificativa }
//   POST /triagens           { sintomas, localizacao, ... }  -> triagem + recomendação
//   GET  /triagens/me                                         -> histórico do paciente
//   POST /audio/transcrever  multipart "audio"                -> { texto }

import { FileSystemUploadType, uploadAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { API_URL } from './config';
import { comoLista, comoObjeto, mensagemDoServidor, type Bruto } from './http';

export type MensagemHistorico = { role: 'user' | 'assistant'; content: string };

export type RespostaAssistente = {
  resposta: string;
  especialidade: string | null;
  confianca: number;
  justificativa: string;
};

export type DadosTriagem = {
  sintomas: string[];
  localizacao: string;
  duracao_sintomas: string;
  intensidade: number; // 1 a 5
  faixa_etaria: string;
  observacoes?: string | null;
};

export type ResultadoTriagem = {
  idTriagem: number | string | null;
  especialidade: string;
  idEspecialidade: number | string | null;
  confianca: number | null;
  justificativa: string;
};

const MENSAGENS_POR_STATUS: Record<number, string> = {
  401: 'Sua sessão expirou. Entre novamente para conversar com o assistente.',
  403: 'Apenas pacientes podem usar o assistente.',
  404: 'Não encontramos seu cadastro de paciente.',
  422: 'O assistente não conseguiu relacionar os sintomas a uma especialidade disponível. Tente descrever de outro jeito.',
  500: 'O assistente está indisponível no momento. Tente novamente mais tarde.',
  502: 'O assistente não respondeu agora. Tente novamente em instantes.',
};

async function postar(caminho: string, corpo: BodyInit, token: string | null, json: boolean, erroPadrao: string): Promise<unknown> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, {
      method: 'POST',
      headers: {
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: corpo,
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique sua internet.');
  }
  if (!resposta.ok) {
    const doServidor = resposta.status === 400 ? await mensagemDoServidor(resposta) : null;
    throw new Error(doServidor ?? MENSAGENS_POR_STATUS[resposta.status] ?? erroPadrao);
  }
  return resposta.json();
}

// O backend usa só as últimas 20 mensagens do histórico.
export async function conversarComAssistente(mensagem: string, historico: MensagemHistorico[], token: string | null): Promise<RespostaAssistente> {
  const dados = comoObjeto(
    await postar('/triagens/chat', JSON.stringify({ mensagem, historico: historico.slice(-20) }), token, true, 'Não foi possível conversar com o assistente.'),
  );
  const confianca = Number(dados.confianca);
  return {
    resposta: String(dados.resposta ?? '').trim(),
    especialidade: dados.especialidade ? String(dados.especialidade) : null,
    confianca: Number.isFinite(confianca) ? confianca : 0,
    justificativa: String(dados.justificativa ?? '').trim(),
  };
}

function lerResultado(dados: Bruto): ResultadoTriagem {
  const rec: Bruto = dados.recomendacao ?? dados.recomendacoes?.[0] ?? dados;
  const confianca = Number(rec.confianca ?? dados.confianca);
  return {
    idTriagem: dados.id_triagem ?? dados.id ?? null,
    especialidade: String(rec.especialidade ?? rec.especialidade_nome ?? rec.nome_especialidade ?? dados.especialidade ?? '').trim(),
    idEspecialidade: rec.id_especialidade ?? dados.id_especialidade ?? null,
    confianca: Number.isFinite(confianca) ? confianca : null,
    justificativa: String(rec.justificativa ?? dados.justificativa ?? '').trim(),
  };
}

// Cria a triagem; a IA escolhe a especialidade e o backend grava a recomendação.
export async function analisarTriagem(dados: DadosTriagem, token: string | null): Promise<ResultadoTriagem> {
  const corpo = { ...dados, observacoes: dados.observacoes?.trim() || null };
  return lerResultado(comoObjeto(await postar('/triagens', JSON.stringify(corpo), token, true, 'Não foi possível analisar a triagem.')));
}

export type TriagemSalva = ResultadoTriagem & {
  // Data e hora em ISO (data_triagem)
  dataHora: string;
  sintomas: string;
  localizacao: string;
  duracao: string;
  intensidade: number | null;
  observacoes: string;
  // Consulta ligada à triagem (null quando ainda não virou agendamento)
  idAgendamento: number | string | null;
};

// GET /triagens/me: pré-triagens do paciente logado, mais recentes primeiro.
export async function listarMinhasTriagens(token: string | null): Promise<TriagemSalva[]> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/triagens/me`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique sua internet.');
  }
  if (resposta.status === 401) throw new Error('Sua sessão expirou. Entre novamente.');
  if (!resposta.ok) throw new Error('Não foi possível carregar suas pré-triagens.');
  const intensidade = (valor: unknown) => {
    const n = Number(valor);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  return comoLista(await resposta.json())
    .map((t) => ({
      ...lerResultado(t),
      dataHora: String(t.data_triagem ?? t.created_at ?? t.data ?? ''),
      sintomas: String(t.sintomas ?? '').trim(),
      localizacao: String(t.localizacao ?? '').trim(),
      duracao: String(t.duracao_sintomas ?? '').trim(),
      intensidade: intensidade(t.intensidade),
      observacoes: String(t.observacoes ?? '').trim(),
      idAgendamento: t.id_agendamento ?? null,
    }))
    .sort((a, b) => (Date.parse(b.dataHora) || 0) - (Date.parse(a.dataHora) || 0));
}

const TIPOS_AUDIO: Record<string, string> = {
  m4a: 'audio/m4a',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  webm: 'audio/webm',
  aac: 'audio/m4a',
  '3gp': 'audio/mp4',
};

// Envia a gravação do aparelho e devolve o texto transcrito.
export async function transcreverAudio(uri: string, token: string | null): Promise<string> {
  let dados: Bruto;
  if (Platform.OS === 'web') {
    const formulario = new FormData();
    const blob = await (await fetch(uri)).blob();
    const tipo = blob.type?.split(';')[0] || 'audio/webm';
    formulario.append('audio', new File([blob], `relato.${tipo.split('/')[1] || 'webm'}`, { type: tipo }));
    dados = comoObjeto(await postar('/audio/transcrever', formulario, token, false, 'Não foi possível transcrever o áudio.'));
  } else {
    // No celular o envio é feito pelo módulo nativo (multipart), que lê o arquivo gravado direto do disco.
    // O FormData com { uri } do fetch falhava antes de chegar ao servidor.
    const extensao = (uri.split('?')[0].split('.').pop() || 'm4a').toLowerCase();
    let resposta: Awaited<ReturnType<typeof uploadAsync>>;
    try {
      resposta = await uploadAsync(`${API_URL}/audio/transcrever`, uri, {
        httpMethod: 'POST',
        uploadType: FileSystemUploadType.MULTIPART,
        fieldName: 'audio',
        mimeType: TIPOS_AUDIO[extensao] ?? 'audio/m4a',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      throw new Error('Não foi possível enviar o áudio ao servidor. Verifique sua internet e tente novamente.');
    }
    let corpo: Bruto = {};
    try {
      corpo = JSON.parse(resposta.body || '{}');
    } catch {
      corpo = {};
    }
    if (resposta.status < 200 || resposta.status >= 300) {
      const doServidor = typeof corpo.erro === 'string' && resposta.status === 400 ? corpo.erro : null;
      throw new Error(doServidor ?? MENSAGENS_POR_STATUS[resposta.status] ?? 'Não foi possível transcrever o áudio.');
    }
    dados = comoObjeto(corpo);
  }
  const texto = String(dados.texto ?? '').trim();
  if (!texto) throw new Error('Não conseguimos entender o áudio. Tente gravar novamente, em um lugar silencioso.');
  return texto;
}

// "1995-02-10" -> "30-39 anos" (a IA só precisa da faixa, que não é gravada no banco)
export function faixaEtariaDe(dataNascimento: string, hoje = new Date()): string | null {
  const [a, m, d] = dataNascimento.split('-').map(Number);
  if (!a || !m || !d) return null;
  let idade = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade -= 1;
  if (idade < 0 || idade > 120) return null;
  if (idade < 12) return '0-11 anos';
  if (idade < 18) return '12-17 anos';
  if (idade < 30) return '18-29 anos';
  if (idade >= 60) return '60 anos ou mais';
  const inicio = Math.floor(idade / 10) * 10;
  return `${inicio}-${inicio + 9} anos`;
}

export const FAIXAS_ETARIAS = ['0-11 anos', '12-17 anos', '18-29 anos', '30-39 anos', '40-49 anos', '50-59 anos', '60 anos ou mais'];
