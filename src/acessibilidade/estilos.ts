import { cores } from '../tema/cores';
import type { Preferencias } from '../servicos/preferencias';

const MULTIPLICADORES: Record<Preferencias['escalaFonte'], number> = {
  normal: 1,
  grande: 1.15,
  extra: 1.3,
};

export type PaletaAcessivel = {
  texto: string;
  textoSecundario: string;
  borda: string;
  bordaForte: string;
  destaque: string;
  destaqueFundo: string;
  destaqueTexto: string;
  fundoSuave: string;
  espessuraBorda: number;
};

export function multiplicadorDeFonte(preferencias: Preferencias): number {
  return MULTIPLICADORES[preferencias.escalaFonte];
}

export function fonteEscalada(tamanho: number, preferencias: Preferencias): number {
  return Math.round(tamanho * multiplicadorDeFonte(preferencias));
}

export function alturaEscalada(altura: number, preferencias: Preferencias): number {
  return Math.round(altura * multiplicadorDeFonte(preferencias));
}

export function paletaAcessivel(preferencias: Preferencias): PaletaAcessivel {
  if (preferencias.altoContraste) {
    return {
      texto: '#000000',
      textoSecundario: '#1a1a1a',
      borda: '#000000',
      bordaForte: '#000000',
      destaque: '#000000',
      destaqueFundo: '#000000',
      destaqueTexto: '#ffffff',
      fundoSuave: '#ffffff',
      espessuraBorda: 2,
    };
  }

  return {
    texto: cores.texto,
    textoSecundario: cores.textoSecundario,
    borda: cores.borda,
    bordaForte: cores.bordaForte,
    destaque: cores.primaria,
    destaqueFundo: cores.primaria,
    destaqueTexto: cores.superficie,
    fundoSuave: cores.fundoSuave,
    espessuraBorda: 1,
  };
}

export function descreverEscala(escala: Preferencias['escalaFonte']): string {
  if (escala === 'grande') return 'Fonte grande';
  if (escala === 'extra') return 'Fonte extra grande';
  return 'Fonte normal';
}
