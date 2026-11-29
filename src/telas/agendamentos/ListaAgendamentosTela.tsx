import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BarraAbas,
  CartaoAgendamento,
  Carregando,
  EstadoErro,
  EstadoVazio,
  Tela,
  Toast,
  agendamentoEstaAtivo,
  dataHoraNoPassado,
  formatarDataCurta,
  useRecurso,
} from '../../componentes';
import { usePreferencias } from '../../acessibilidade/PreferenciasContext';
import {
  alturaEscalada,
  fonteEscalada,
  paletaAcessivel,
} from '../../acessibilidade/estilos';
import { useAuth } from '../../contexto/AuthContext';
import { listarAgendamentosPaciente } from '../../servicos/agendamentos';
import type { Preferencias } from '../../servicos/preferencias';
import { cores, espacos, raios } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { Agendamento } from '../../tipos/api';
import { textoParam } from './comum';

type AbaAgendamentos = 'proximos' | 'realizados' | 'cancelados' | 'todos';

function ehFuturo(agendamento: Agendamento): boolean {
  return !dataHoraNoPassado(agendamento.data_consulta, agendamento.hora_consulta);
}

function ehProximo(agendamento: Agendamento): boolean {
  return agendamentoEstaAtivo(agendamento.status) && ehFuturo(agendamento);
}

function ehRealizado(agendamento: Agendamento): boolean {
  return (
    agendamento.status === 'REALIZADO' ||
    (agendamentoEstaAtivo(agendamento.status) && !ehFuturo(agendamento))
  );
}

function chaveDataHora(agendamento: Agendamento): string {
  return `${agendamento.data_consulta}${agendamento.hora_consulta}`;
}

function ordenarProximosPrimeiro(lista: Agendamento[]): Agendamento[] {
  const proximos = lista
    .filter(ehProximo)
    .sort((a, b) => chaveDataHora(a).localeCompare(chaveDataHora(b)));
  const demais = lista
    .filter((agendamento) => !ehProximo(agendamento))
    .sort((a, b) => chaveDataHora(b).localeCompare(chaveDataHora(a)));

  return [...proximos, ...demais];
}

export function ListaAgendamentosTela() {
  const params = useLocalSearchParams<{ aviso?: string | string[] }>();
  const { usuario, token } = useAuth();
  const { preferencias } = usePreferencias();
  const [aba, setAba] = useState<AbaAgendamentos>('proximos');
  const [aviso, setAviso] = useState<string | null>(() => textoParam(params.aviso));
  const estilos = useMemo(() => criarEstilos(preferencias), [preferencias]);

  const recurso = useRecurso(`meus-agendamentos:${usuario?.id ?? 0}`, () =>
    usuario ? listarAgendamentosPaciente(usuario.id, token) : Promise.resolve([]),
  );

  const grupos = useMemo(() => {
    const lista = recurso.dados ?? [];

    return {
      proximos: lista
        .filter(ehProximo)
        .sort((a, b) => chaveDataHora(a).localeCompare(chaveDataHora(b))),
      realizados: lista
        .filter(ehRealizado)
        .sort((a, b) => chaveDataHora(b).localeCompare(chaveDataHora(a))),
      cancelados: lista
        .filter((agendamento) => agendamento.status === 'CANCELADO')
        .sort((a, b) => chaveDataHora(b).localeCompare(chaveDataHora(a))),
      todos: ordenarProximosPrimeiro(lista),
    } satisfies Record<AbaAgendamentos, Agendamento[]>;
  }, [recurso.dados]);

  function abrirDetalhes(agendamento: Agendamento) {
    router.push(`/(app)/agendamentos/${agendamento.id_agendamento}`);
  }

  function agendarAtendimento() {
    router.push({
      pathname: '/(app)/agendamento/especialidade',
      params: { reiniciar: '1' },
    });
  }

  function renderizarConteudo() {
    if (recurso.carregando) {
      return <Carregando mensagem="Buscando seus agendamentos..." />;
    }

    if (recurso.erro) {
      return <EstadoErro mensagem={recurso.erro} aoTentarNovamente={recurso.recarregar} />;
    }

    if ((recurso.dados ?? []).length === 0) {
      return (
        <EstadoVazio
          titulo="Você ainda não tem agendamentos"
          descricao="Quando você marcar um atendimento, ele aparece aqui para acompanhar data, horário e status."
          acaoTitulo="Agendar atendimento"
          aoAcao={agendarAtendimento}
        />
      );
    }

    const itens = grupos[aba];

    if (itens.length === 0) {
      const vazios: Record<AbaAgendamentos, { titulo: string; descricao: string }> = {
        proximos: {
          titulo: 'Nenhum atendimento futuro',
          descricao: 'Você não tem consultas marcadas para os próximos dias.',
        },
        realizados: {
          titulo: 'Nenhum atendimento realizado',
          descricao: 'Consultas concluídas aparecerão nesta aba.',
        },
        cancelados: {
          titulo: 'Nenhum atendimento cancelado',
          descricao: 'Consultas canceladas aparecerão nesta aba.',
        },
        todos: {
          titulo: 'Nenhum agendamento encontrado',
          descricao: 'Tente outra aba ou agende um novo atendimento.',
        },
      };
      const texto = vazios[aba];

      return (
        <EstadoVazio
          titulo={texto.titulo}
          descricao={texto.descricao}
          acaoTitulo={aba === 'proximos' || aba === 'todos' ? 'Agendar atendimento' : undefined}
          aoAcao={aba === 'proximos' || aba === 'todos' ? agendarAtendimento : undefined}
        />
      );
    }

    return (
      <View style={estilos.lista}>
        <Text style={estilos.resumo}>
          {itens.length} {itens.length === 1 ? 'agendamento' : 'agendamentos'}
        </Text>

        {itens.map((agendamento) => (
          <View key={agendamento.id_agendamento} style={estilos.item}>
            <CartaoAgendamento
              agendamento={agendamento}
              aoPressionar={() => abrirDetalhes(agendamento)}
            />
            <Pressable
              onPress={() => abrirDetalhes(agendamento)}
              accessibilityRole="button"
              accessibilityLabel={`Ver detalhes do agendamento de ${agendamento.especialidade_nome} em ${formatarDataCurta(agendamento.data_consulta)}`}
              style={({ pressed }) => [
                estilos.linkDetalhes,
                pressed ? estilos.pressionado : null,
              ]}
            >
              <Text style={estilos.linkTexto}>Ver detalhes ›</Text>
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  return (
    <Tela
      titulo="Meus agendamentos"
      subtitulo="Acompanhe suas consultas e veja os detalhes."
      aoVoltar={() => router.back()}
      acaoDireita={
        <Pressable
          onPress={() => router.push('/(app)/perfil')}
          accessibilityRole="button"
          accessibilityLabel="Abrir meu perfil"
          style={({ pressed }) => [estilos.botaoCabecalho, pressed ? estilos.pressionado : null]}
        >
          <Text style={estilos.botaoCabecalhoTexto}>Perfil</Text>
        </Pressable>
      }
    >
      {aviso ? (
        <Toast mensagem={aviso} tom="sucesso" aoFechar={() => setAviso(null)} />
      ) : null}

      <BarraAbas
        ativa={aba}
        aoMudar={(chave) => setAba(chave as AbaAgendamentos)}
        abas={[
          { chave: 'proximos', rotulo: 'Próximos', contagem: grupos.proximos.length },
          { chave: 'realizados', rotulo: 'Realizados', contagem: grupos.realizados.length },
          { chave: 'cancelados', rotulo: 'Cancelados', contagem: grupos.cancelados.length },
          { chave: 'todos', rotulo: 'Todos', contagem: grupos.todos.length },
        ]}
      />

      {renderizarConteudo()}
    </Tela>
  );
}

function criarEstilos(preferencias: Preferencias) {
  const paleta = paletaAcessivel(preferencias);

  return StyleSheet.create({
    lista: {
      gap: espacos.sm,
    },
    item: {
      gap: espacos.xs,
    },
    resumo: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      lineHeight: alturaEscalada(fontes.altura.xs, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.textoSecundario,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    linkDetalhes: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: espacos.sm,
      alignSelf: 'flex-start',
      borderRadius: raios.sm,
    },
    linkTexto: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.sm, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.destaque,
    },
    botaoCabecalho: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: espacos.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: raios.pill,
      borderWidth: paleta.espessuraBorda,
      borderColor: paleta.bordaForte,
      backgroundColor: cores.superficie,
    },
    botaoCabecalhoTexto: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    pressionado: {
      opacity: 0.8,
    },
  });
}
