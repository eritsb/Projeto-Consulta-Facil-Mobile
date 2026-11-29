import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Botao,
  Campo,
  Carregando,
  EstadoErro,
  ModalConfirmacao,
  Progresso,
  Tela,
  Toast,
  useRecurso,
} from '../../componentes';
import { useAuth } from '../../contexto/AuthContext';
import { buscarPaciente } from '../../servicos/pacientes';
import { cores, espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import { calcularIdade } from '../../utilitarios/formatos';
import { useTriagem } from './contexto';
import {
  OPCOES_DURACAO,
  OPCOES_LOCALIZACAO,
  OPCOES_SINTOMAS,
  RESPOSTAS_VAZIAS,
  idadeValida,
  montarPayload,
  payloadCompleto,
  type RespostasTriagem,
} from './opcoes';
import { limparRascunho, lerRascunho, salvarRascunho } from './rascunho';
import { SelecaoIntensidade, SelecaoOpcoes } from './Selecao';

const PERGUNTAS = [
  {
    titulo: 'O que você está sentindo?',
    ajuda: 'Selecione um ou mais sintomas.',
  },
  {
    titulo: 'Onde você sente isso?',
    ajuda: 'Escolha a região mais próxima.',
  },
  {
    titulo: 'Há quanto tempo você sente isso?',
    ajuda: 'Escolha a opção que mais se parece com o seu caso.',
  },
  {
    titulo: 'Qual é a intensidade?',
    ajuda: 'De 1 (muito leve) a 5 (muito forte).',
  },
  {
    titulo: 'Quer contar mais alguma coisa?',
    ajuda: 'Opcional. Você pode pular esta etapa.',
  },
];

const PERGUNTA_IDADE = {
  titulo: 'Qual é a sua idade?',
  ajuda: 'Precisamos dessa informação para orientar melhor. Ela fica apenas neste aparelho.',
};

export function TriagemPerguntasTela() {
  const { usuario, token } = useAuth();
  const {
    definirPayload,
    definirRecomendacao,
    definirAvisoSalvamento,
    limpar: limparTriagem,
  } = useTriagem();

  const [respostas, setRespostas] = useState<RespostasTriagem | null>(null);
  const [passo, setPasso] = useState(0);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const rascunho = useRecurso(`triagem-rascunho:${usuario?.id ?? 0}`, () =>
    usuario ? lerRascunho(usuario.id) : Promise.resolve(null),
  );

  const perfil = useRecurso(`triagem-perfil:${usuario?.id ?? 0}`, () =>
    usuario ? buscarPaciente(usuario.id, token) : Promise.resolve(null),
  );

  useEffect(() => {
    if (!usuario || !respostas) return;
    void salvarRascunho(usuario.id, respostas);
  }, [respostas, usuario]);

  const respostasAtuais = respostas ?? rascunho.dados ?? RESPOSTAS_VAZIAS;
  const idadePerfil = perfil.dados?.data_nascimento
    ? calcularIdade(perfil.dados.data_nascimento)
    : null;
  const precisaIdade = idadePerfil === null;
  const totalEtapas = precisaIdade ? 6 : 5;
  const passoAtual = Math.min(passo, totalEtapas - 1);
  const pergunta = passoAtual < PERGUNTAS.length ? PERGUNTAS[passoAtual] : PERGUNTA_IDADE;
  const ultimaEtapa = passoAtual === totalEtapas - 1;

  function atualizar(parcial: Partial<RespostasTriagem>) {
    setRespostas((anterior) => ({ ...(anterior ?? respostasAtuais), ...parcial }));
  }

  function alternarSintoma(valor: string) {
    setRespostas((anterior) => {
      const base = anterior ?? respostasAtuais;
      const existe = base.sintomas.includes(valor);
      return {
        ...base,
        sintomas: existe
          ? base.sintomas.filter((sintoma) => sintoma !== valor)
          : [...base.sintomas, valor],
      };
    });
  }

  function podeContinuar(): boolean {
    if (passoAtual === 0) return respostasAtuais.sintomas.length > 0;
    if (passoAtual === 1) return Boolean(respostasAtuais.localizacao);
    if (passoAtual === 2) return Boolean(respostasAtuais.duracao);
    if (passoAtual === 3) return respostasAtuais.intensidade !== null;
    if (passoAtual === 4) return true;
    return idadeValida(respostasAtuais.idadeManual) !== null;
  }

  function voltar() {
    setAviso(null);
    if (passoAtual > 0) {
      setPasso(passoAtual - 1);
      return;
    }
    router.back();
  }

  function finalizar() {
    if (!usuario) return;

    const idade = idadePerfil ?? idadeValida(respostasAtuais.idadeManual);
    const payload = montarPayload(usuario.id, respostasAtuais, idade);

    if (!payloadCompleto(payload)) {
      setAviso('Responda todas as perguntas obrigatórias antes de finalizar.');
      return;
    }

    definirPayload(payload);
    definirRecomendacao(null);
    definirAvisoSalvamento(null);
    router.push('/(app)/triagem/processamento');
  }

  function continuar() {
    setAviso(null);
    if (ultimaEtapa) {
      finalizar();
      return;
    }
    setPasso(passoAtual + 1);
  }

  async function cancelar() {
    setConfirmandoCancelamento(false);
    if (usuario) await limparRascunho(usuario.id);
    limparTriagem();
    router.replace('/(app)/triagem');
  }

  function renderizarResposta() {
    if (passoAtual === 0) {
      return (
        <SelecaoOpcoes
          opcoes={OPCOES_SINTOMAS}
          selecionadas={respostasAtuais.sintomas}
          multipla
          rotuloGrupo="Sintomas"
          aoSelecionar={alternarSintoma}
        />
      );
    }

    if (passoAtual === 1) {
      return (
        <SelecaoOpcoes
          opcoes={OPCOES_LOCALIZACAO}
          selecionadas={respostasAtuais.localizacao ? [respostasAtuais.localizacao] : []}
          rotuloGrupo="Localização do sintoma"
          aoSelecionar={(valor) => atualizar({ localizacao: valor })}
        />
      );
    }

    if (passoAtual === 2) {
      return (
        <SelecaoOpcoes
          opcoes={OPCOES_DURACAO}
          selecionadas={respostasAtuais.duracao ? [respostasAtuais.duracao] : []}
          rotuloGrupo="Duração do sintoma"
          aoSelecionar={(valor) => atualizar({ duracao: valor })}
        />
      );
    }

    if (passoAtual === 3) {
      return (
        <SelecaoIntensidade
          valor={respostasAtuais.intensidade}
          aoSelecionar={(valor) => atualizar({ intensidade: valor })}
        />
      );
    }

    if (passoAtual === 4) {
      return (
        <Campo
          valor={respostasAtuais.observacoes}
          aoMudar={(valor) => atualizar({ observacoes: valor })}
          label="Informações adicionais (opcional)"
          placeholder="Ex.: quando começou, se piora em algum momento..."
          rotuloAcessivel="Informações adicionais sobre o que você sente"
          multiline
          numeroLinhas={4}
          maxLength={500}
        />
      );
    }

    return (
      <Campo
        valor={respostasAtuais.idadeManual}
        aoMudar={(valor) =>
          atualizar({ idadeManual: valor.replace(/\D/g, '').slice(0, 3) })
        }
        label="Idade em anos"
        placeholder="Ex.: 32"
        rotuloAcessivel="Sua idade em anos"
        tipoTeclado="number-pad"
        maxLength={3}
      />
    );
  }

  const rodape = (
    <View style={estilos.rodape}>
      <View style={estilos.linhaBotoes}>
        <Botao
          titulo="Voltar"
          variante="secundaria"
          aoPressionar={voltar}
          estilo={estilos.botao}
        />
        <Botao
          titulo={ultimaEtapa ? 'Finalizar' : 'Continuar'}
          aoPressionar={continuar}
          desabilitado={!podeContinuar()}
          estilo={estilos.botao}
        />
      </View>
      <Botao
        titulo="Cancelar triagem"
        variante="texto"
        compacto
        aoPressionar={() => setConfirmandoCancelamento(true)}
      />
    </View>
  );

  if (!usuario) {
    return (
      <Tela titulo="Triagem" subtitulo="Responda com calma." aoVoltar={() => router.back()}>
        <Carregando mensagem="Carregando sua triagem..." />
      </Tela>
    );
  }

  if (perfil.carregando || rascunho.carregando) {
    return (
      <Tela titulo="Triagem" subtitulo="Responda com calma." aoVoltar={() => router.back()}>
        <Carregando mensagem="Preparando sua triagem..." />
      </Tela>
    );
  }

  if (perfil.erro) {
    return (
      <Tela titulo="Triagem" subtitulo="Responda com calma." aoVoltar={() => router.back()}>
        <EstadoErro mensagem={perfil.erro} aoTentarNovamente={perfil.recarregar} />
      </Tela>
    );
  }

  return (
    <>
      <Tela
        titulo="Triagem"
        subtitulo="Responda com calma. Você pode voltar e ajustar as respostas."
        aoVoltar={voltar}
        rodape={rodape}
      >
        <Progresso
          atual={passoAtual + 1}
          total={totalEtapas}
          rotulo={passoAtual === 5 ? 'Pergunta extra' : undefined}
        />

        {aviso ? (
          <Toast mensagem={aviso} tom="aviso" aoFechar={() => setAviso(null)} />
        ) : null}

        <View style={estilos.blocoPergunta}>
          <Text style={estilos.pergunta} accessibilityRole="header">
            {pergunta.titulo}
          </Text>
          <Text style={estilos.ajuda}>{pergunta.ajuda}</Text>
        </View>

        {renderizarResposta()}
      </Tela>

      <ModalConfirmacao
        visivel={confirmandoCancelamento}
        titulo="Cancelar triagem?"
        mensagem="Suas respostas salvas neste aparelho serão apagadas."
        textoConfirmar="Cancelar triagem"
        textoCancelar="Continuar respondendo"
        aoConfirmar={cancelar}
        aoCancelar={() => setConfirmandoCancelamento(false)}
        perigoso
      />
    </>
  );
}

const estilos = StyleSheet.create({
  blocoPergunta: {
    gap: espacos.xs,
    marginTop: espacos.sm,
  },
  pergunta: {
    fontSize: fontes.tamanho.xl,
    lineHeight: fontes.altura.xl,
    fontWeight: fontes.peso.extra,
    color: cores.texto,
  },
  ajuda: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
  },
  rodape: {
    gap: espacos.sm,
  },
  linhaBotoes: {
    flexDirection: 'row',
    gap: espacos.sm,
  },
  botao: {
    flex: 1,
  },
});
