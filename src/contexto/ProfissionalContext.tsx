// Painel do profissional logado (agenda, horários e consultas), compartilhado pelas telas da área.
// Cada tela atualiza os dados ao ganhar foco, como a versão web faz ao abrir a página.

import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Usuario } from '../servicos/autenticacao';
import { chaveLidasProfissional, lerNotificacoesLidas, salvarNotificacoesLidas } from '../servicos/armazenamento';
import { dataDeHoje, horaAgora } from '../servicos/datas';
import { gerarNotificacoes, type Notificacao } from '../servicos/notificacoes';
import { carregarPainelProfissional, type PainelProfissional } from '../servicos/profissional';
import { useAuth } from './AuthContext';

type ContextoProfissional = {
  usuario: Usuario;
  painel: PainelProfissional | null;
  carregando: boolean;
  erro: string;
  // silencioso: atualiza sem esconder o que já está na tela
  carregar: (silencioso?: boolean) => Promise<void>;
  notificacoes: Notificacao[];
  marcarComoLidas: (ids: string[]) => void;
};

const Contexto = createContext<ContextoProfissional | null>(null);

export function ProfissionalProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth() as { usuario: Usuario };
  const [painel, setPainel] = useState<PainelProfissional | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [lidas, setLidas] = useState<Set<string>>(new Set());
  const idLidasCarregadas = useRef<unknown>(null);

  const carregar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCarregando(true);
      setErro('');
      try {
        const novo = await carregarPainelProfissional(usuario);
        setPainel(novo);
        const id = novo.profissional.id;
        if (idLidasCarregadas.current !== id) {
          idLidasCarregadas.current = id;
          setLidas(await lerNotificacoesLidas(chaveLidasProfissional(id)));
        }
      } catch (e) {
        // Atualização em segundo plano que falhou: mantém os dados que já estavam na tela
        if (!silencioso) setErro(e instanceof Error ? e.message : 'Não foi possível carregar seus dados.');
      } finally {
        setCarregando(false);
      }
    },
    [usuario],
  );

  const notificacoes = useMemo(() => {
    if (!painel) return [];
    return gerarNotificacoes(painel, dataDeHoje(), horaAgora()).map((n) => ({ ...n, lida: lidas.has(n.id) }));
  }, [painel, lidas]);

  const idProfissional = painel?.profissional.id;
  const marcarComoLidas = useCallback(
    (ids: string[]) => {
      setLidas((atuais) => {
        const novas = new Set([...atuais, ...ids]);
        if (idProfissional != null) salvarNotificacoesLidas(chaveLidasProfissional(idProfissional), novas);
        return novas;
      });
    },
    [idProfissional],
  );

  const valor = useMemo(
    () => ({ usuario, painel, carregando, erro, carregar, notificacoes, marcarComoLidas }),
    [usuario, painel, carregando, erro, carregar, notificacoes, marcarComoLidas],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useProfissional(): ContextoProfissional {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useProfissional deve ser usado dentro de ProfissionalProvider.');
  return contexto;
}

// Carrega o painel ao abrir a tela; nas próximas vezes atualiza sem tirar o conteúdo da tela.
export function usePainelAoFocar() {
  const contexto = useProfissional();
  const { carregar } = contexto;
  const jaTinha = useRef(contexto.painel !== null);
  useFocusEffect(
    useCallback(() => {
      const tarefa = setTimeout(() => {
        carregar(jaTinha.current);
        jaTinha.current = true;
      }, 0);
      return () => clearTimeout(tarefa);
    }, [carregar]),
  );
  return contexto;
}
