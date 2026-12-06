// Cores, fonte e preferências de acessibilidade (Perfil > Acessibilidade).
// Igual ao global.css da versão web:
//   fonteMaior     -> todo o texto 25% maior
//   altoContraste  -> textos mais escuros, bordas visíveis e azul mais forte (contraste mínimo 4,5:1)
//   lembreteDias   -> usado nas notificações do paciente
// As preferências ficam salvas neste aparelho e valem também antes do login.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';

import { lerJson, salvarJson } from '../servicos/armazenamento';

const CHAVE = 'consultaFacil:preferencias';

export type Preferencias = { fonteMaior: boolean; altoContraste: boolean; lembreteDias: number };

export const PREFERENCIAS_PADRAO: Preferencias = { fonteMaior: false, altoContraste: false, lembreteDias: 1 };

const CORES_NORMAIS = {
  primaria: '#00b8dd',
  primariaClara: '#e3f7fb',
  titulo: '#1b2333',
  texto: '#2b3445',
  textoSuave: '#6b7688',
  subtitulo: '#9aa5b8',
  textoClaro: '#8399b2',
  borda: '#e9eef4',
  placeholder: '#c3ccd9',
  fundoBotaoVoltar: '#f0f3f8',
  sucesso: '#16a34a',
  fundoSucesso: '#dcfce7',
  bordaCampo: '#e9eef4',
};

const CORES_ALTO_CONTRASTE: typeof CORES_NORMAIS = {
  primaria: '#006a82',
  primariaClara: '#d6eff5',
  titulo: '#000000',
  texto: '#0b1220',
  textoSuave: '#2d3748',
  subtitulo: '#3f4a5c',
  textoClaro: '#3f4a5c',
  borda: '#6b7688',
  placeholder: '#5b6678',
  fundoBotaoVoltar: '#e1e6ee',
  sucesso: '#14532d',
  fundoSucesso: '#d5f5df',
  bordaCampo: '#3f4a5c',
};

export type Cores = typeof CORES_NORMAIS;

type Peso = '400' | '500' | '600' | '700' | '800';

const FAMILIAS: Record<Peso, string> = {
  '400': 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_800ExtraBold',
};

export type Tema = {
  cores: Cores;
  alto: boolean;
  escala: number;
  // Texto: tamanho em px (como no CSS: 1rem = 16px), peso e cor
  t: (tamanho: number, peso?: Peso, cor?: string, alturaLinha?: number) => TextStyle;
  // Tamanho que acompanha "letras maiores" (ícones e emojis)
  f: (tamanho: number) => number;
};

type ContextoTema = {
  tema: Tema;
  preferencias: Preferencias;
  alterarPreferencias: (novas: Preferencias) => Promise<boolean>;
};

function criarTema(preferencias: Preferencias): Tema {
  const escala = preferencias.fonteMaior ? 1.25 : 1;
  const cores = preferencias.altoContraste ? CORES_ALTO_CONTRASTE : CORES_NORMAIS;
  return {
    cores,
    alto: preferencias.altoContraste,
    escala,
    f: (tamanho) => Math.round(tamanho * escala),
    t: (tamanho, peso = '400', cor, alturaLinha) => ({
      fontSize: tamanho * escala,
      fontFamily: FAMILIAS[peso],
      ...(cor ? { color: cor } : {}),
      ...(alturaLinha ? { lineHeight: tamanho * escala * alturaLinha } : {}),
    }),
  };
}

const Contexto = createContext<ContextoTema | null>(null);

function normalizar(salvas: Partial<Preferencias> | null): Preferencias {
  return {
    fonteMaior: salvas?.fonteMaior === true,
    altoContraste: salvas?.altoContraste === true,
    lembreteDias: [1, 2, 7].includes(Number(salvas?.lembreteDias)) ? Number(salvas?.lembreteDias) : 1,
  };
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const [preferencias, setPreferencias] = useState<Preferencias>(PREFERENCIAS_PADRAO);

  useEffect(() => {
    let ativo = true;
    lerJson<Partial<Preferencias> | null>(CHAVE, null).then((salvas) => {
      if (ativo) setPreferencias(normalizar(salvas));
    });
    return () => {
      ativo = false;
    };
  }, []);

  // Aplica na hora e guarda. Devolve false se não foi possível guardar.
  const alterarPreferencias = useCallback(async (novas: Preferencias) => {
    setPreferencias(novas);
    return salvarJson(CHAVE, novas);
  }, []);

  const valor = useMemo(
    () => ({ tema: criarTema(preferencias), preferencias, alterarPreferencias }),
    [preferencias, alterarPreferencias],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

function useContextoTema(): ContextoTema {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useTema deve ser usado dentro de TemaProvider.');
  return contexto;
}

export function useTema(): Tema {
  return useContextoTema().tema;
}

export function usePreferencias() {
  const { preferencias, alterarPreferencias } = useContextoTema();
  return { preferencias, alterarPreferencias };
}

// Estilos que dependem do tema (cores e tamanho de letra). Uso:
//   const criarEstilos = (tema: Tema) => ({ ... });
//   const s = useEstilos(criarEstilos);
type FolhaDeEstilos = Parameters<typeof StyleSheet.create>[0];

export function useEstilos<T extends FolhaDeEstilos>(fabrica: (tema: Tema) => T): Readonly<T> {
  const tema = useTema();
  return useMemo(() => StyleSheet.create(fabrica(tema)), [tema, fabrica]);
}

// Declara a fábrica de estilos de uma tela (mantém os tipos do StyleSheet). Uso:
//   const criarEstilos = estilos((tema) => ({ caixa: { flexDirection: 'row' } }));
export function estilos<T extends FolhaDeEstilos>(fabrica: (tema: Tema) => T & FolhaDeEstilos): (tema: Tema) => T {
  return fabrica;
}

// Sombra leve (equivale ao box-shadow do CSS)
export function sombra(opacidade = 0.08, raio = 8, y = 2, cor = '#1b2333') {
  return {
    shadowColor: cor,
    shadowOpacity: opacidade,
    shadowRadius: raio,
    shadowOffset: { width: 0, height: y },
    elevation: Math.max(1, Math.round(raio / 3)),
  };
}
