import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { realizarLogin, type Usuario } from '../servicos/autenticacao';
import { limparLembretes } from '../servicos/lembretes';
import { lerSessao, limparSessao, salvarSessao } from '../servicos/sessao';

type EstadoAuth = {
  usuario: Usuario | null;
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<Usuario>;
  sair: () => Promise<void>;
};

const AuthContext = createContext<EstadoAuth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    lerSessao().then((salvo) => {
      if (!ativo) return;
      setUsuario(salvo);
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
  }, []);

  const entrar = useCallback(async (email: string, senha: string) => {
    const novo = await realizarLogin(email, senha);
    await salvarSessao(novo);
    setUsuario(novo);
    return novo;
  }, []);

  const sair = useCallback(async () => {
    await limparLembretes();
    await limparSessao();
    setUsuario(null);
  }, []);

  const valor = useMemo(() => ({ usuario, carregando, entrar, sair }), [usuario, carregando, entrar, sair]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): EstadoAuth {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return contexto;
}
