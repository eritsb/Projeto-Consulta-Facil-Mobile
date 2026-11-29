import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  BarraAbas,
  Botao,
  Carregando,
  Cartao,
  EstadoErro,
  EstadoVazio,
  Etiqueta,
  Tela,
  Toast,
  agendamentoEstaAtivo,
  dataHoraNoPassado,
  formatarDataCurta,
  formatarHora,
  useRecurso,
  type TomEtiqueta,
} from '../../componentes';
import { useAuth } from '../../contexto/AuthContext';
import { listarAgendamentosPaciente } from '../../servicos/agendamentos';
import {
  agendarLembretesLocais,
  lembretesLocaisDisponiveis,
  sincronizarLembretesAtivos,
} from '../../servicos/notificacoes';
import { cores, espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { Agendamento } from '../../tipos/api';

type ItemAviso = {
  id: string;
  titulo: string;
  descricao: string;
  tom: TomEtiqueta;
  agendamento: Agendamento;
};

type Aviso = {
  texto: string;
  tom: 'info' | 'sucesso' | 'erro' | 'aviso';
};

function chaveLidas(idPaciente: number): string {
  return `consultaFacil.notificacoes.lidas.${idPaciente}`;
}

function chaveAtivos(idPaciente: number): string {
  return `consultaFacil.notificacoes.lembretes.${idPaciente}`;
}

export function NotificacoesTela() {
  const { usuario, token } = useAuth();
  const [filtro, setFiltro] = useState('todas');
  const [lidas, setLidas] = useState<string[]>([]);
  const [lidasCarregadas, setLidasCarregadas] = useState(false);
  const [lembretesAtivos, setLembretesAtivos] = useState(false);
  const [ativando, setAtivando] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const recurso = useRecurso(`notificacoes:${usuario?.id ?? 0}`, () =>
    usuario ? listarAgendamentosPaciente(usuario.id, token) : Promise.resolve([]),
  );

  useEffect(() => {
    if (!usuario) return;

    let ativo = true;

    Promise.all([
      AsyncStorage.getItem(chaveLidas(usuario.id)),
      AsyncStorage.getItem(chaveAtivos(usuario.id)),
    ])
      .then(([brutoLidas, brutoAtivos]) => {
        if (!ativo) return;

        if (brutoLidas) {
          try {
            const lista = JSON.parse(brutoLidas) as unknown;
            if (Array.isArray(lista)) {
              setLidas(lista.filter((item): item is string => typeof item === 'string'));
            }
          } catch {
            setLidas([]);
          }
        }

        setLembretesAtivos(brutoAtivos === '1');
        setLidasCarregadas(true);
      })
      .catch(() => {
        if (ativo) setLidasCarregadas(true);
      });

    return () => {
      ativo = false;
    };
  }, [usuario]);

  useEffect(() => {
    if (!usuario || !lidasCarregadas) return;
    void AsyncStorage.setItem(chaveLidas(usuario.id), JSON.stringify(lidas)).catch(
      () => {},
    );
  }, [lidas, lidasCarregadas, usuario]);

  const consultasFuturas = useMemo(
    () =>
      (recurso.dados ?? [])
        .filter(
          (agendamento) =>
            agendamentoEstaAtivo(agendamento.status) &&
            !dataHoraNoPassado(agendamento.data_consulta, agendamento.hora_consulta),
        )
        .sort((a, b) =>
          `${a.data_consulta}${a.hora_consulta}`.localeCompare(
            `${b.data_consulta}${b.hora_consulta}`,
          ),
        ),
    [recurso.dados],
  );

  const itens = useMemo<ItemAviso[]>(
    () =>
      consultasFuturas.map((agendamento) => ({
        id: `consulta-${agendamento.id_agendamento}`,
        titulo:
          agendamento.status === 'CONFIRMADO'
            ? 'Consulta confirmada'
            : 'Lembrete de consulta',
        descricao: `${agendamento.especialidade_nome} com ${agendamento.profissional_nome}`,
        tom: agendamento.status === 'CONFIRMADO' ? 'sucesso' : 'info',
        agendamento,
      })),
    [consultasFuturas],
  );

  const naoLidas = useMemo(
    () => itens.filter((item) => !lidas.includes(item.id)),
    [itens, lidas],
  );

  const visiveis = filtro === 'nao-lidas' ? naoLidas : itens;

  useEffect(() => {
    if (!lembretesAtivos || !lidasCarregadas || !recurso.dados) return;
    void sincronizarLembretesAtivos(recurso.dados);
  }, [lembretesAtivos, lidasCarregadas, recurso.dados]);

  function marcarComoLida(id: string) {
    setLidas((anterior) => (anterior.includes(id) ? anterior : [...anterior, id]));
  }

  function marcarTodas() {
    setLidas((anterior) => {
      const conjunto = new Set(anterior);
      itens.forEach((item) => conjunto.add(item.id));
      return Array.from(conjunto);
    });
  }

  async function ativarLembretes() {
    if (!usuario) return;

    if (!lembretesLocaisDisponiveis()) {
      setAviso({
        texto: 'Lembretes locais não estão disponíveis na versão web.',
        tom: 'info',
      });
      return;
    }

    setAtivando(true);
    setAviso(null);

    try {
      const resultado = await agendarLembretesLocais(consultasFuturas);
      setLembretesAtivos(resultado.ativo);

      if (resultado.ativo) {
        await AsyncStorage.setItem(chaveAtivos(usuario.id), '1');
      } else {
        await AsyncStorage.removeItem(chaveAtivos(usuario.id));
      }

      setAviso({
        texto: resultado.mensagem,
        tom: resultado.ativo ? 'sucesso' : 'aviso',
      });
    } catch (falha) {
      setAviso({
        texto:
          falha instanceof Error
            ? falha.message
            : 'Não foi possível ativar os lembretes.',
        tom: 'erro',
      });
    } finally {
      setAtivando(false);
    }
  }

  function renderizarConteudo() {
    if (recurso.carregando || !lidasCarregadas) {
      return <Carregando mensagem="Carregando avisos..." />;
    }

    if (recurso.erro) {
      return (
        <EstadoErro mensagem={recurso.erro} aoTentarNovamente={recurso.recarregar} />
      );
    }

    if (itens.length === 0) {
      return (
        <EstadoVazio
          titulo="Nenhum aviso por aqui"
          descricao="Quando você tiver consultas futuras, os lembretes e confirmações aparecerão aqui."
          acaoTitulo="Agendar atendimento"
          aoAcao={() =>
            router.push({
              pathname: '/(app)/agendamento/especialidade',
              params: { reiniciar: '1' },
            })
          }
        />
      );
    }

    if (visiveis.length === 0) {
      return (
        <EstadoVazio
          titulo="Tudo em dia"
          descricao="Você já marcou todos os avisos como lidos."
          acaoTitulo="Ver todos"
          aoAcao={() => setFiltro('todas')}
        />
      );
    }

    return (
      <View style={estilos.lista}>
        <View style={estilos.linhaResumo}>
          <Text style={estilos.resumo}>
            {naoLidas.length === 0
              ? 'Todos os avisos foram lidos'
              : `${naoLidas.length} ${naoLidas.length === 1 ? 'aviso não lido' : 'avisos não lidos'}`}
          </Text>
          {naoLidas.length > 0 ? (
            <Botao
              titulo="Marcar todas como lidas"
              variante="texto"
              compacto
              aoPressionar={marcarTodas}
            />
          ) : null}
        </View>

        {visiveis.map((item) => {
          const lida = lidas.includes(item.id);

          return (
            <Cartao key={item.id}>
              <View
                accessible
                accessibilityLabel={`${item.titulo}. ${item.descricao}. ${formatarDataCurta(
                  item.agendamento.data_consulta,
                )} às ${formatarHora(item.agendamento.hora_consulta)}. ${
                  lida ? 'Lida.' : 'Não lida.'
                }`}
              >
                <View style={estilos.linhaTopo}>
                  <Etiqueta texto={lida ? 'Lida' : 'Nova'} tom={lida ? 'neutro' : item.tom} />
                  <Text style={estilos.data}>
                    {formatarDataCurta(item.agendamento.data_consulta)} às{' '}
                    {formatarHora(item.agendamento.hora_consulta)}
                  </Text>
                </View>

                <Text style={estilos.titulo}>{item.titulo}</Text>
                <Text style={estilos.descricao}>{item.descricao}</Text>
                <Text style={estilos.local}>{item.agendamento.clinica_nome}</Text>
              </View>

              {!lida ? (
                <Botao
                  titulo="Marcar como lida"
                  variante="secundaria"
                  compacto
                  aoPressionar={() => marcarComoLida(item.id)}
                  rotuloAcessivel={`Marcar ${item.titulo} como lido`}
                />
              ) : null}
            </Cartao>
          );
        })}
      </View>
    );
  }

  return (
    <Tela
      titulo="Avisos"
      subtitulo="Lembretes e confirmações das suas consultas."
      aoVoltar={() => router.back()}
    >
      {aviso ? (
        <Toast
          mensagem={aviso.texto}
          tom={aviso.tom}
          aoFechar={() => setAviso(null)}
        />
      ) : null}

      <Cartao>
        <Text style={estilos.secaoTitulo} accessibilityRole="header">
          Lembretes no aparelho
        </Text>
        <Text style={estilos.textoApoio}>
          Ative para receber um aviso antes das suas consultas futuras. O conteúdo é
          genérico e não mostra dados de saúde.
        </Text>

        {lembretesAtivos ? <Etiqueta texto="Lembretes ativos" tom="sucesso" /> : null}

        {lembretesLocaisDisponiveis() ? (
          <Botao
            titulo={lembretesAtivos ? 'Atualizar lembretes' : 'Ativar lembretes'}
            aoPressionar={ativarLembretes}
            carregando={ativando}
            variante={lembretesAtivos ? 'secundaria' : 'primaria'}
            rotuloAcessivel={
              lembretesAtivos ? 'Atualizar lembretes locais' : 'Ativar lembretes locais'
            }
          />
        ) : (
          <Toast
            mensagem="Na versão web, os lembretes locais não estão disponíveis."
            tom="info"
          />
        )}
      </Cartao>

      <BarraAbas
        ativa={filtro}
        aoMudar={setFiltro}
        abas={[
          { chave: 'todas', rotulo: 'Todas', contagem: itens.length },
          { chave: 'nao-lidas', rotulo: 'Não lidas', contagem: naoLidas.length },
        ]}
      />

      {renderizarConteudo()}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  secaoTitulo: {
    fontSize: fontes.tamanho.lg,
    lineHeight: fontes.altura.lg,
    fontWeight: fontes.peso.extra,
    color: cores.texto,
  },
  textoApoio: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
  },
  lista: {
    gap: espacos.sm,
  },
  linhaResumo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacos.sm,
  },
  resumo: {
    flex: 1,
    fontSize: fontes.tamanho.xs,
    fontWeight: fontes.peso.forte,
    color: cores.textoSecundario,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  linhaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacos.sm,
    marginBottom: espacos.xs,
  },
  data: {
    fontSize: fontes.tamanho.xs,
    color: cores.textoSecundario,
  },
  titulo: {
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    fontWeight: fontes.peso.forte,
    color: cores.texto,
  },
  descricao: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
  },
  local: {
    fontSize: fontes.tamanho.xs,
    color: cores.textoSuave,
  },
});
