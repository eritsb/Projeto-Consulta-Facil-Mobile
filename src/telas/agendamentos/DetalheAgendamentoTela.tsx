import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Botao,
  Cartao,
  Carregando,
  EstadoErro,
  EstadoVazio,
  Etiqueta,
  ModalConfirmacao,
  Tela,
  Toast,
  agendamentoEstaAtivo,
  dataHoraNoPassado,
  etiquetaDoStatus,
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
import { buscarAgendamento, cancelarAgendamento } from '../../servicos/agendamentos';
import type { Preferencias } from '../../servicos/preferencias';
import { espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { Agendamento } from '../../tipos/api';
import { LinhaDetalhe } from './LinhaDetalhe';
import { mensagemDeFalha, numeroPositivo } from './comum';

export function DetalheAgendamentoTela() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = numeroPositivo(params.id);
  const { token } = useAuth();
  const { preferencias } = usePreferencias();
  const estilos = useMemo(() => criarEstilos(preferencias), [preferencias]);

  const recurso = useRecurso(`agendamento-detalhe:${id ?? 0}`, () =>
    id
      ? buscarAgendamento(id, token)
      : Promise.reject(new Error('Agendamento não informado.')),
  );

  const [atualizado, setAtualizado] = useState<Agendamento | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const agendamento = atualizado ?? recurso.dados;
  const status = agendamento ? etiquetaDoStatus(agendamento.status) : null;
  const podeCancelar = agendamento ? agendamentoEstaAtivo(agendamento.status) : false;
  const podeReagendar =
    agendamento !== null &&
    agendamentoEstaAtivo(agendamento.status) &&
    !dataHoraNoPassado(agendamento.data_consulta, agendamento.hora_consulta);

  function reagendar() {
    if (!agendamento || !podeReagendar) return;

    router.push({
      pathname: '/(app)/agendamentos/reagendar',
      params: {
        idAgendamento: String(agendamento.id_agendamento),
        idProfissional: String(agendamento.id_profissional),
        especialidadeNome: agendamento.especialidade_nome,
        profissionalNome: agendamento.profissional_nome,
        clinicaNome: agendamento.clinica_nome,
      },
    });
  }

  async function cancelar() {
    if (!agendamento || cancelando) return;

    setCancelando(true);
    setErroAcao(null);
    setSucesso(null);

    try {
      const cancelado = await cancelarAgendamento(agendamento.id_agendamento, token);
      setAtualizado(cancelado);
      setConfirmando(false);
      setSucesso('Agendamento cancelado com sucesso.');
    } catch (falha) {
      setConfirmando(false);

      if (falha instanceof ApiError && falha.status === 409) {
        setAtualizado(null);
        setErroAcao(
          'Este agendamento já foi cancelado ou realizado. Atualizando as informações...',
        );
        recurso.recarregar();
      } else {
        setErroAcao(
          mensagemDeFalha(falha, 'Não foi possível cancelar o agendamento. Tente novamente.'),
        );
      }
    } finally {
      setCancelando(false);
    }
  }

  function renderizarConteudo() {
    if (!id) {
      return (
        <EstadoVazio
          simbolo="!"
          titulo="Agendamento não encontrado"
          descricao="O código do agendamento é inválido. Volte para a lista e escolha novamente."
          acaoTitulo="Ver meus agendamentos"
          aoAcao={() => router.replace('/(app)/agendamentos')}
        />
      );
    }

    if (recurso.carregando) {
      return <Carregando mensagem="Carregando detalhes do agendamento..." />;
    }

    if (recurso.erro) {
      return <EstadoErro mensagem={recurso.erro} aoTentarNovamente={recurso.recarregar} />;
    }

    if (!agendamento) {
      return (
        <EstadoVazio
          simbolo="!"
          titulo="Agendamento não encontrado"
          descricao="Não encontramos este agendamento. Ele pode ter sido removido."
          acaoTitulo="Ver meus agendamentos"
          aoAcao={() => router.replace('/(app)/agendamentos')}
        />
      );
    }

    const dia = nomeDiaSemana(agendamento.data_consulta);
    const data = formatarDataLonga(agendamento.data_consulta);
    const hora = formatarHora(agendamento.hora_consulta);
    const horaFim = agendamento.hora_fim ? formatarHora(agendamento.hora_fim) : null;
    const dataTexto = dia ? `${dia}, ${data}` : data;

    let explicacao: string | null = null;
    if (agendamento.status === 'CANCELADO') {
      explicacao = 'Este agendamento está cancelado e não pode ser alterado.';
    } else if (agendamento.status === 'REALIZADO') {
      explicacao = 'Este atendimento já foi realizado e não pode ser cancelado.';
    }

    return (
      <>
        {sucesso ? (
          <Toast mensagem={sucesso} tom="sucesso" aoFechar={() => setSucesso(null)} />
        ) : null}
        {erroAcao ? (
          <Toast mensagem={erroAcao} tom="erro" aoFechar={() => setErroAcao(null)} />
        ) : null}

        <View style={estilos.topoStatus}>
          <Text style={estilos.especialidade}>{agendamento.especialidade_nome}</Text>
          {status ? <Etiqueta texto={status.texto} tom={status.tom} /> : null}
        </View>

        <Cartao>
          <LinhaDetalhe
            rotulo="Profissional"
            valor={agendamento.profissional_nome}
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Clínica"
            valor={agendamento.clinica_nome}
            preferencias={preferencias}
          />
          <LinhaDetalhe rotulo="Data" valor={dataTexto} preferencias={preferencias} />
          <LinhaDetalhe
            rotulo="Horário"
            valor={horaFim ? `${hora} às ${horaFim}` : hora}
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Observação"
            valor={
              agendamento.observacao?.trim()
                ? agendamento.observacao.trim()
                : 'Nenhuma observação registrada.'
            }
            preferencias={preferencias}
          />
          <LinhaDetalhe
            rotulo="Solicitado em"
            valor={formatarDataCurta(agendamento.data_criacao)}
            preferencias={preferencias}
          />
        </Cartao>

        {explicacao ? (
          <Text style={estilos.explicacao} accessibilityLiveRegion="polite">
            {explicacao}
          </Text>
        ) : null}

        <Botao
          titulo="Ver todos os meus agendamentos"
          aoPressionar={() => router.push('/(app)/agendamentos')}
          variante="secundaria"
        />
      </>
    );
  }

  const agendamentoValido = Boolean(id && agendamento && !recurso.carregando && !recurso.erro);

  return (
    <>
      <Tela
        titulo="Detalhes do agendamento"
        subtitulo="Confira as informações e gerencie sua consulta."
        aoVoltar={() => router.back()}
        rodape={
          agendamentoValido && (podeReagendar || podeCancelar) ? (
            <View style={estilos.acoes}>
              {podeReagendar ? (
                <Botao
                  titulo="Reagendar"
                  aoPressionar={reagendar}
                  variante="secundaria"
                  estilo={estilos.acao}
                />
              ) : null}
              {podeCancelar ? (
                <Botao
                  titulo="Cancelar agendamento"
                  aoPressionar={() => setConfirmando(true)}
                  variante="perigo"
                  estilo={estilos.acao}
                />
              ) : null}
            </View>
          ) : null
        }
      >
        {renderizarConteudo()}
      </Tela>

      <ModalConfirmacao
        visivel={confirmando}
        titulo="Cancelar agendamento?"
        mensagem={
          agendamento
            ? `Você vai cancelar a consulta de ${agendamento.especialidade_nome} com ${agendamento.profissional_nome} em ${formatarDataLonga(agendamento.data_consulta)} às ${formatarHora(agendamento.hora_consulta)}. Essa ação não pode ser desfeita.`
            : 'Deseja cancelar este agendamento?'
        }
        textoConfirmar="Sim, cancelar"
        textoCancelar="Manter agendamento"
        aoConfirmar={cancelar}
        aoCancelar={() => {
          if (!cancelando) setConfirmando(false);
        }}
        carregando={cancelando}
        perigoso
      />
    </>
  );
}

function criarEstilos(preferencias: Preferencias) {
  const paleta = paletaAcessivel(preferencias);

  return StyleSheet.create({
    topoStatus: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: espacos.sm,
    },
    especialidade: {
      flex: 1,
      fontSize: fonteEscalada(fontes.tamanho.xl, preferencias),
      lineHeight: alturaEscalada(fontes.altura.xl, preferencias),
      fontWeight: fontes.peso.extra,
      color: paleta.texto,
    },
    explicacao: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.md, preferencias),
      color: paleta.textoSecundario,
    },
    acoes: {
      flexDirection: 'row',
      gap: espacos.sm,
    },
    acao: {
      flex: 1,
    },
  });
}
