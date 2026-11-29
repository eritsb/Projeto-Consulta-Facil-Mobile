import AsyncStorage from '@react-native-async-storage/async-storage';

export type EscalaFonte = 'normal' | 'grande' | 'extra';

export type Preferencias = {
  escalaFonte: EscalaFonte;
  altoContraste: boolean;
  lembretes: boolean;
};

export const PREFERENCIAS_PADRAO: Preferencias = {
  escalaFonte: 'normal',
  altoContraste: false,
  lembretes: true,
};

export const CHAVE_PREFERENCIAS = 'consultaFacil.preferencias';

let cache: Preferencias | null = null;
const ouvintes = new Set<(preferencias: Preferencias) => void>();

function normalizar(valor: unknown): Preferencias {
  const dados =
    valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : ({} as Record<string, unknown>);
  const escala = dados.escalaFonte;

  return {
    escalaFonte: escala === 'grande' || escala === 'extra' ? escala : 'normal',
    altoContraste: dados.altoContraste === true,
    lembretes:
      typeof dados.lembretes === 'boolean' ? dados.lembretes : PREFERENCIAS_PADRAO.lembretes,
  };
}

function publicar(preferencias: Preferencias) {
  cache = preferencias;
  ouvintes.forEach((ouvinte) => ouvinte(preferencias));
}

export function preferenciasAtuais(): Preferencias | null {
  return cache;
}

export function assinarPreferencias(ouvinte: (preferencias: Preferencias) => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export async function carregarPreferencias(): Promise<Preferencias> {
  if (cache) return cache;

  try {
    const bruto = await AsyncStorage.getItem(CHAVE_PREFERENCIAS);
    const lidas = bruto ? normalizar(JSON.parse(bruto)) : PREFERENCIAS_PADRAO;
    cache = lidas;
    return lidas;
  } catch {
    cache = PREFERENCIAS_PADRAO;
    return cache;
  }
}

export async function salvarPreferencias(preferencias: Preferencias): Promise<void> {
  const normalizadas = normalizar(preferencias);
  await AsyncStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(normalizadas));
  publicar(normalizadas);
}

export async function atualizarPreferencia<K extends keyof Preferencias>(
  chave: K,
  valor: Preferencias[K],
): Promise<void> {
  const atuais = cache ?? (await carregarPreferencias());
  await salvarPreferencias({ ...atuais, [chave]: valor });
}
