import type { TriagemPayload } from '../../tipos/triagem';

export type RespostasTriagem = {
  sintomas: string[];
  localizacao: string;
  duracao: string;
  intensidade: number | null;
  observacoes: string;
  idadeManual: string;
};

export type OpcaoIntensidade = {
  valor: number;
  descricao: string;
};

export const RESPOSTAS_VAZIAS: RespostasTriagem = {
  sintomas: [],
  localizacao: '',
  duracao: '',
  intensidade: null,
  observacoes: '',
  idadeManual: '',
};

export const OPCOES_SINTOMAS = [
  'Dor',
  'Febre',
  'Tosse',
  'Cansaço',
  'Alteração na pele',
  'Outro',
] as const;

export const OPCOES_LOCALIZACAO = [
  'Cabeça/pescoço',
  'Peito',
  'Abdômen',
  'Braços/pernas',
  'Costas',
  'Pele',
  'Não sei',
] as const;

export const OPCOES_DURACAO = ['Hoje', 'Dias', 'Semanas', 'Meses', 'Não sei'] as const;

export const OPCOES_INTENSIDADE: OpcaoIntensidade[] = [
  { valor: 1, descricao: 'Muito leve' },
  { valor: 2, descricao: 'Leve' },
  { valor: 3, descricao: 'Moderada' },
  { valor: 4, descricao: 'Forte' },
  { valor: 5, descricao: 'Muito forte' },
];

export function idadeValida(valor: string): number | null {
  if (!valor.trim()) return null;
  const idade = Number(valor);
  if (!Number.isInteger(idade)) return null;
  if (idade < 0 || idade > 120) return null;
  return idade;
}

export function montarPayload(
  idPaciente: number,
  respostas: RespostasTriagem,
  idade: number | null,
): TriagemPayload {
  const observacoes = respostas.observacoes.trim();

  return {
    id_paciente: idPaciente,
    sintomas: [...respostas.sintomas],
    localizacao: respostas.localizacao,
    duracao: respostas.duracao,
    intensidade: respostas.intensidade ?? 0,
    febre: respostas.sintomas.includes('Febre'),
    idade,
    ...(observacoes ? { observacoes } : {}),
  };
}

export function payloadCompleto(payload: TriagemPayload | null): payload is TriagemPayload {
  if (!payload) return false;
  if (!Number.isFinite(payload.id_paciente) || payload.id_paciente <= 0) return false;
  if (payload.sintomas.length === 0) return false;
  if (!payload.localizacao.trim()) return false;
  if (!payload.duracao.trim()) return false;
  if (!Number.isInteger(payload.intensidade)) return false;
  if (payload.intensidade < 1 || payload.intensidade > 5) return false;
  if (payload.idade === null || !Number.isInteger(payload.idade)) return false;
  return true;
}
