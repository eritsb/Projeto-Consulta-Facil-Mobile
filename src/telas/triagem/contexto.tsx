import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import type { RecomendacaoIA, TriagemPayload } from '../../tipos/triagem';

type EstadoTriagem = {
  payload: TriagemPayload | null;
  recomendacao: RecomendacaoIA | null;
  avisoSalvamento: string | null;
  definirPayload: (payload: TriagemPayload | null) => void;
  definirRecomendacao: (recomendacao: RecomendacaoIA | null) => void;
  definirAvisoSalvamento: (aviso: string | null) => void;
  limpar: () => void;
};

const TriagemContext = createContext<EstadoTriagem | null>(null);

export function TriagemProvider({ children }: { children: ReactNode }) {
  const [payload, setPayload] = useState<TriagemPayload | null>(null);
  const [recomendacao, setRecomendacao] = useState<RecomendacaoIA | null>(null);
  const [avisoSalvamento, setAvisoSalvamento] = useState<string | null>(null);

  const definirPayload = useCallback((novo: TriagemPayload | null) => {
    setPayload(novo);
  }, []);

  const definirRecomendacao = useCallback((nova: RecomendacaoIA | null) => {
    setRecomendacao(nova);
  }, []);

  const definirAvisoSalvamento = useCallback((aviso: string | null) => {
    setAvisoSalvamento(aviso);
  }, []);

  const limpar = useCallback(() => {
    setPayload(null);
    setRecomendacao(null);
    setAvisoSalvamento(null);
  }, []);

  const valor = useMemo(
    () => ({
      payload,
      recomendacao,
      avisoSalvamento,
      definirPayload,
      definirRecomendacao,
      definirAvisoSalvamento,
      limpar,
    }),
    [
      payload,
      recomendacao,
      avisoSalvamento,
      definirPayload,
      definirRecomendacao,
      definirAvisoSalvamento,
      limpar,
    ],
  );

  return <TriagemContext.Provider value={valor}>{children}</TriagemContext.Provider>;
}

export function useTriagem(): EstadoTriagem {
  const contexto = useContext(TriagemContext);
  if (!contexto) throw new Error('useTriagem deve ser usado dentro de TriagemProvider.');
  return contexto;
}
