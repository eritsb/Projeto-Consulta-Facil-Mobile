import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Botao,
  Cartao,
  Carregando,
  EstadoErro,
  EstadoVazio,
  ModalConfirmacao,
  Tela,
  Toast,
  agendamentoEstaAtivo,
  dataHoraNoPassado,
  formatarDataCurta,
  formatarDataLonga,
  formatarHora,
  nomeDiaSemana,
  useRecurso,
} from '../../componentes';
import { usePreferencias } from '../../acessibilidade/PreferenciasContext';
import {
  alturaEscalada,
  fonteEscalada,
  paletaAcessivel,
} from '../../acessibilidade/estilos';
import { useAuth } from '../../contexto/AuthContext';
import { ApiError } from '../../servicos/api';
import {
  buscarAgendamento,
  cancelarAgendamento,
  criarAgendamento,
} from '../../servicos/agendamentos';
import { listarDisponibilidades } from '../../servicos/catalogo';
import type { Preferencias } from '../../servicos/preferencias';
import { espacos, raios } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { Agendamento, Disponibilidade } from '../../tipos/api';
import { LinhaDetalhe } from './LinhaDetalhe';
import { mensagemDeFalha, numeroPositivo } from './comum';

type GrupoData = {
  data: string;
  horarios: Disponibilidade[];
};

type ResultadoParcial = {
  novo: Agendamento;
  mensagem: string;
};

export function ReagendarTela() {
  const params = useLocalSearchParams<{
    idAgendamento?: string | string[];
    idProfissional?: string | string[];
  }>();
  const idAgendamento = numeroPositivo(params.idAgendamento);
  const idProfissionalParam = numeroPositivo(params.idProfissional);

  const { usuario, token } = useAuth();
  const { preferencias } = usePreferencias();
  const estilos = useMemo(() => criarEstilos(preferencias), [preferencias]);

  const recurso = useRecurso(
    `reagendar:${idAgendamento ?? 0}:${idProfissionalParam ?? 0}`,
    async () => {
      if (!idAgendamento || !idProfissionalParam) {
        throw new Error('Dados do reagendamento incompletos.');
      }

      const [antigo, disponibilidades] = await Promise.all([
        buscarAgendamento(idAgendamento, token),
        listarDisponibilidades(idProfissionalParam, token),
      ]);

      return { antigo, disponibilidades };
    },
  );

  const [selecionado, setSelecionado] = useState<Disponibilidade | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [cancelandoAntigo, setCancelandoAntigo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultadoParcial, setResultadoParcial] = useState<ResultadoParcial | null>(null);

  const antigo = recurso.dados?.antigo ?? null;

  const grupos = useMemo<GrupoData[]>(() => {
    const dados = recurso.dados;
    if (!dados) return [];

    const mapa = new Map<string, Disponibilidade[]>();

    dados.disponibilidades
      .filter((disponibilidade) => {
        const mesmoHorarioAntigo =
          disponibilidade.id_disponibilidade === dados.antigo.id_disponibilidade ||
          (disponibilidade.data === dados.antigo.data_consulta &&
            formatarHora(disponibilidade.hora_inicio) ===
              formatarHora(dados.antigo.hora_consulta));

        return (
          disponibilidade.status === 'DISPONIVEL' &&
          !dataHoraNoPassado(disponibilidade.data, disponibilidade.hora_inicio) &&
          !mesmoHorarioAntigo
        );
      })
      .forEach((disponibilidade) => {
        const horarios = mapa.get(disponibilidade.data) ?? [];
        horarios.push(disponibilidade);
        mapa.set(disponibilidade.data, horarios);
      });

    return Array.from(mapa.entries())
      .sort(([dataA], [dataB]) => dataA.localeCompare(dataB))
      .map(([data, horarios]) => ({
        data,
        horarios: horarios.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)),
      }));
  }, [recurso.dados]);

  function selecionar(disponibilidade: Disponibilidade) {
    if (processando) return;
    setSelecionado(disponibilidade);
    setErro(null);
  }

  async function confirmarReagendamento() {
    if (!usuario || !antigo || !selecionado || processando) return;

    setConfirmando(false);
    setErro(null);
    setProcessando(true);

    let novo: Agendamento;

    try {
      novo = await criarAgendamento(
        {
          id_paciente: usuario.id,
          id_profissional: antigo.id_profissional,
          id_disponibilidade: selecionado.id_disponibilidade,
          observacao: antigo.observacao?.trim() ? antigo.observacao : undefined,
        },
        token,
      );
    } catch (falha) {
      if (falha instanceof ApiError && falha.status === 409) {
        setSelecionado(null);
        setErro(
          'Este horário acabou de ser ocupado. Escolha outro horário e tente novamente. Seu agendamento antigo continua ativo.',
        );
      } else {
        setErro(
          mensagemDeFalha(
            falha,
            'Não foi possível criar o novo agendamento. Seu agendamento antigo continua ativo. Tente novamente.',
          ),
        );
      }
      setProcessando(false);
      return;
    }

    try {
      await cancelarAgendamento(antigo.id_agendamento, token);
    } catch (falha) {
      if (!(falha instanceof ApiError && falha.status === 409)) {
        setResultadoParcial({
          novo,
          mensagem:
            'O novo agendamento foi criado, mas não conseguimos cancelar o antigo. Ele continua ativo. Não refaça o agendamento: tente cancelar o antigo novamente abaixo.',
        });
        setProcessando(false);
        return;
      }
    }

    router.replace({
      pathname: '/(app)/agendamentos',
      params: {
        aviso: `Agendamento reagendado para ${formatarDataCurta(novo.data_consulta)} às ${formatarHora(novo.hora_consulta)}.`,
      },
    });
  }

  async function tentarCancelarAntigo() {
    if (!antigo || !resultadoParcial || cancelandoAntigo) return;

    setCancelandoAntigo(true);

    try {
      await cancelarAgendamento(antigo.id_agendamento, token);
    } catch (falha) {
      if (!(falha instanceof ApiError && falha.status === 409)) {
        setResultadoParcial({
          ...resultadoParcial,
          mensagem: mensagemDeFalha(
            falha,
            'Ainda não foi possível cancelar o agendamento antigo. Ele continua ativo. Tente novamente mais tarde.',
          ),
        });
        setCancelandoAntigo(false);
        return;
      }
    }

    setCancelandoAntigo(false);
    router.replace({
      pathname: '/(app)/agendamentos',
      params: {
        aviso: 'O agendamento anterior foi cancelado. O novo horário está confirmado.',
      },
    });
  }

  function renderizarResultadoParcial(resultado: ResultadoParcial) {
    return (
      <>
        <Toast mensagem={resultado.mensagem} tom="aviso" />

        <Cartao>
          <Text style={estilos.tituloCartao}>Novo agendamento confirmado</Text>
          <LinhaDetalhe
            rotulo="Especialidade"
            valor={resultado.novo.especialidade_nome}
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Profissional"
            valor={resultado.novo.profissional_nome}
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Data"
            valor={`${nomeDiaSemana(resultado.novo.data_consulta)}, ${formatarDataLonga(resultado.novo.data_consulta)}`}
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Horário"
            valor={formatarHora(resultado.novo.hora_consulta)}
            preferencias={preferencias}
          />
        </Cartao>

        <Botao
          titulo="Ver novo agendamento"
          aoPressionar={() =>
            router.replace(`/(app)/agendamentos/${resultado.novo.id_agendamento}`)
          }
        />
        <Botao
          titulo="Tentar cancelar o antigo novamente"
          aoPressionar={tentarCancelarAntigo}
          variante="secundaria"
          carregando={cancelandoAntigo}
        />
        <Botao
          titulo="Voltar para meus agendamentos"
          aoPressionar={() => router.replace('/(app)/agendamentos')}
          variante="texto"
        />
      </>
    );
  }

  function renderizarConteudo() {
    if (!idAgendamento || !idProfissionalParam) {
      return (
        <EstadoVazio
          simbolo="!"
          titulo="Não foi possível reagendar"
          descricao="Faltam informações do agendamento. Volte aos detalhes e tente novamente."
          acaoTitulo="Voltar"
          aoAcao={() => router.back()}
        />
      );
    }

    if (recurso.carregando) {
      return <Carregando mensagem="Buscando horários disponíveis..." />;
    }

    if (recurso.erro) {
      return <EstadoErro mensagem={recurso.erro} aoTentarNovamente={recurso.recarregar} />;
    }

    if (resultadoParcial) {
      return renderizarResultadoParcial(resultadoParcial);
    }

    if (
      antigo &&
      !antigoValido
    ) {
      return (
        <EstadoVazio
          simbolo="!"
          titulo="Este agendamento não pode ser reagendado"
          descricao="Só é possível reagendar consultas futuras que estejam agendadas ou confirmadas."
          acaoTitulo="Voltar aos detalhes"
          aoAcao={() => router.back()}
        />
      );
    }

    if (grupos.length === 0) {
      return (
        <EstadoVazio
          titulo="Nenhum horário disponível"
          descricao="Este profissional não tem outros horários livres no momento. Seu agendamento atual continua ativo."
          acaoTitulo="Voltar aos detalhes"
          aoAcao={() => router.back()}
        />
      );
    }

    return (
      <>
        {erro ? <Toast mensagem={erro} tom="erro" aoFechar={() => setErro(null)} /> : null}

        <Text style={estilos.orientacao}>
          Escolha um novo horário. O agendamento atual só será cancelado depois que o novo for
          criado com sucesso.
        </Text>

        {grupos.map((grupo) => (
          <Cartao key={grupo.data}>
            <Text style={estilos.dia}>{nomeDiaSemana(grupo.data)}</Text>
            <Text style={estilos.data}>{formatarDataLonga(grupo.data, false)}</Text>

            <View style={estilos.grade}>
              {grupo.horarios.map((disponibilidade) => {
                const ehSelecionado =
                  selecionado?.id_disponibilidade === disponibilidade.id_disponibilidade;
                const hora = formatarHora(disponibilidade.hora_inicio);

                return (
                  <Pressable
                    key={disponibilidade.id_disponibilidade}
                    onPress={() => selecionar(disponibilidade)}
                    disabled={processando}
                    accessibilityRole="button"
                    accessibilityLabel={`${hora}, ${ehSelecionado ? 'selecionado' : 'disponível'}`}
                    accessibilityState={{ selected: ehSelecionado, disabled: processando }}
                    style={({ pressed }) => [
                      estilos.horario,
                      ehSelecionado ? estilos.horarioSelecionado : null,
                      pressed && !ehSelecionado ? estilos.pressionado : null,
                    ]}
                  >
                    <Text
                      style={[
                        estilos.hora,
                        ehSelecionado ? estilos.horaSelecionada : null,
                      ]}
                    >
                      {hora}
                    </Text>
                    <Text
                      style={[
                        estilos.estadoHorario,
                        ehSelecionado ? estilos.estadoSelecionado : null,
                      ]}
                    >
                      {ehSelecionado ? 'Selecionado' : 'Disponível'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Cartao>
        ))}
      </>
    );
  }

  const antigoValido =
    antigo !== null &&
    agendamentoEstaAtivo(antigo.status) &&
    !dataHoraNoPassado(antigo.data_consulta, antigo.hora_consulta);

  const mostrarRodape =
    !resultadoParcial &&
    antigoValido &&
    Boolean(idAgendamento && idProfissionalParam) &&
    grupos.length > 0;

  return (
    <>
      <Tela
        titulo="Reagendar consulta"
        subtitulo={
          antigo
            ? `Hoje: ${formatarDataLonga(antigo.data_consulta)} às ${formatarHora(antigo.hora_consulta)}`
            : 'Escolha uma nova data e horário.'
        }
        aoVoltar={() => {
          if (!processando) router.back();
        }}
        rodape={
          mostrarRodape ? (
            <Botao
              titulo="Confirmar reagendamento"
              aoPressionar={() => setConfirmando(true)}
              desabilitado={!selecionado}
              carregando={processando}
            />
          ) : null
        }
      >
        {renderizarConteudo()}
      </Tela>

      <ModalConfirmacao
        visivel={confirmando}
        titulo="Confirmar reagendamento?"
        mensagem={
          selecionado
            ? `Novo horário: ${nomeDiaSemana(selecionado.data)}, ${formatarDataLonga(selecionado.data)} às ${formatarHora(selecionado.hora_inicio)}. O novo agendamento será criado primeiro; o antigo só será cancelado se a criação der certo.`
            : 'Deseja confirmar o reagendamento?'
        }
        textoConfirmar="Confirmar"
        textoCancelar="Escolher outro"
        aoConfirmar={confirmarReagendamento}
        aoCancelar={() => {
          if (!processando) setConfirmando(false);
        }}
        carregando={processando}
      />
    </>
  );
}

function criarEstilos(preferencias: Preferencias) {
  const paleta = paletaAcessivel(preferencias);

  return StyleSheet.create({
    orientacao: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.md, preferencias),
      color: paleta.textoSecundario,
    },
    tituloCartao: {
      fontSize: fonteEscalada(fontes.tamanho.lg, preferencias),
      lineHeight: alturaEscalada(fontes.altura.lg, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    dia: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.textoSecundario,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    data: {
      fontSize: fonteEscalada(fontes.tamanho.lg, preferencias),
      lineHeight: alturaEscalada(fontes.altura.lg, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    grade: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: espacos.sm,
      marginTop: espacos.xs,
    },
    horario: {
      flexBasis: '30%',
      flexGrow: 1,
      minHeight: 68,
      borderRadius: raios.md,
      borderWidth: paleta.espessuraBorda,
      borderColor: paleta.bordaForte,
      backgroundColor: paleta.fundoSuave,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: espacos.sm,
      gap: 2,
    },
    horarioSelecionado: {
      backgroundColor: paleta.destaqueFundo,
      borderColor: paleta.destaque,
    },
    pressionado: {
      opacity: 0.85,
    },
    hora: {
      fontSize: fonteEscalada(fontes.tamanho.lg, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    horaSelecionada: {
      color: paleta.destaqueTexto,
    },
    estadoHorario: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      fontWeight: fontes.peso.medio,
      color: paleta.textoSecundario,
    },
    estadoSelecionado: {
      color: paleta.destaqueTexto,
    },
  });
}
