import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  PREFERENCIAS_PADRAO,
  assinarPreferencias,
  atualizarPreferencia as persistirPreferencia,
  carregarPreferencias,
  preferenciasAtuais,
  type Preferencias,
} from '../servicos/preferencias';

type EstadoPreferencias = {
  preferencias: Preferencias;
  carregando: boolean;
  atualizarPreferencia: <K extends keyof Preferencias>(
    chave: K,
    valor: Preferencias[K],
  ) => Promise<void>;
};

const PreferenciasContext = createContext<EstadoPreferencias | null>(null);

export function PreferenciasProvider({ children }: { children: ReactNode }) {
  const [preferencias, setPreferencias] = useState<Preferencias>(
    () => preferenciasAtuais() ?? PREFERENCIAS_PADRAO,
  );
  const [carregando, setCarregando] = useState(() => preferenciasAtuais() === null);

  useEffect(() => {
    let ativo = true;
    const cancelar = assinarPreferencias((novas) => {
      if (ativo) setPreferencias(novas);
    });

    carregarPreferencias()
      .then((lidas) => {
        if (ativo) {
          setPreferencias(lidas);
          setCarregando(false);
        }
      })
      .catch(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
      cancelar();
    };
  }, []);

  const atualizar = useCallback(async function atualizar<
    K extends keyof Preferencias,
  >(chave: K, valor: Preferencias[K]) {
    await persistirPreferencia(chave, valor);
  }, []);

  const valor = useMemo<EstadoPreferencias>(
    () => ({ preferencias, carregando, atualizarPreferencia: atualizar }),
    [preferencias, carregando, atualizar],
  );

  return <PreferenciasContext.Provider value={valor}>{children}</PreferenciasContext.Provider>;
}

export function usePreferencias(): EstadoPreferencias {
  const contexto = useContext(PreferenciasContext);
  if (!contexto) {
    throw new Error('usePreferencias deve ser usado dentro de PreferenciasProvider.');
  }
  return contexto;
}
