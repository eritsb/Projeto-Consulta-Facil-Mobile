import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';

import {
  Botao,
  Cartao,
  EstadoVazio,
  Etiqueta,
  Tela,
  Toast,
} from '../../componentes';
import { useAuth } from '../../contexto/AuthContext';
import { cores, espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import { useTriagem } from './contexto';
import { abrirEspecialidades, irParaAtendimentoPorNome } from './encaminhamento';
import { limparRascunho } from './rascunho';
import { comAvisoLegal } from './utilidades';

export function TriagemResultadoTela() {
  const { usuario, token } = useAuth();
  const {
    recomendacao,
    avisoSalvamento,
    definirAvisoSalvamento,
    limpar: limparTriagem,
  } = useTriagem();
  const [encaminhando, setEncaminhando] = useState(false);
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);

  useEffect(() => {
    if (usuario && recomendacao) void limparRascunho(usuario.id);
  }, [usuario, recomendacao]);

  function refazer() {
    limparTriagem();
    router.replace('/(app)/triagem');
  }

  function ligarSamu() {
    void Linking.openURL('tel:192').catch(() => {});
  }

  async function verOpcoes() {
    if (!recomendacao) return;

    setEncaminhando(true);
    setAvisoLocal(null);

    try {
      await irParaAtendimentoPorNome(recomendacao.especialidade, token);
    } catch (falha) {
      setAvisoLocal(
        falha instanceof Error
          ? falha.message
          : 'Não foi possível abrir as opções de atendimento.',
      );
      abrirEspecialidades();
    } finally {
      setEncaminhando(false);
    }
  }

  if (!recomendacao) {
    return (
      <Tela
        titulo="Resultado da triagem"
        aoVoltar={() => router.replace('/(app)/inicio')}
      >
        <EstadoVazio
          titulo="Nenhum resultado disponível"
          descricao="Faça a triagem para receber uma orientação sobre qual atendimento pode ser mais adequado."
          acaoTitulo="Fazer triagem"
          aoAcao={refazer}
        />
      </Tela>
    );
  }

  const emergencia = recomendacao.emergencia === true;

  return (
    <Tela
      titulo="Resultado da triagem"
      subtitulo="Veja a orientação com base nas suas respostas."
      aoVoltar={() => router.replace('/(app)/inicio')}
    >
      {avisoSalvamento ? (
        <Toast
          mensagem={avisoSalvamento}
          tom="aviso"
          aoFechar={() => definirAvisoSalvamento(null)}
        />
      ) : null}

      {avisoLocal ? (
        <Toast mensagem={avisoLocal} tom="erro" aoFechar={() => setAvisoLocal(null)} />
      ) : null}

      {emergencia ? (
        <Cartao estilo={estilos.alerta}>
          <Text style={estilos.alertaTitulo} accessibilityRole="header">
            Atenção: procure atendimento imediato
          </Text>
          <Text style={estilos.alertaTexto}>
            Se os sintomas são intensos ou preocupantes, procure o pronto-socorro mais
            próximo ou ligue para o SAMU 192.
          </Text>
          <Botao
            titulo="Ligar 192"
            variante="perigo"
            aoPressionar={ligarSamu}
            rotuloAcessivel="Ligar para o SAMU no número 192"
          />
        </Cartao>
      ) : null}

      <Cartao>
        <Etiqueta texto="Especialidade sugerida" tom="info" />
        <Text style={estilos.especialidade} accessibilityRole="header">
          {recomendacao.especialidade}
        </Text>
        <Text style={estilos.frase}>
          Com base nas suas respostas, essa pode ser uma especialidade adequada.
        </Text>
        <Text style={estilos.justificativa}>{recomendacao.justificativa}</Text>
        <Text style={estilos.aviso}>{comAvisoLegal(recomendacao.aviso)}</Text>
      </Cartao>

      <Botao
        titulo="Ver opções de atendimento"
        aoPressionar={verOpcoes}
        carregando={encaminhando}
        rotuloAcessivel={`Ver opções de atendimento em ${recomendacao.especialidade}`}
      />

      <Botao
        titulo="Escolher outra especialidade"
        variante="secundaria"
        aoPressionar={abrirEspecialidades}
      />

      <Botao
        titulo="Conversar no chat"
        variante="secundaria"
        aoPressionar={() => router.push('/(app)/ia/chat')}
        rotuloAcessivel="Conversar com o assistente de orientação"
      />

      <Botao
        titulo="Refazer triagem"
        variante="texto"
        compacto
        aoPressionar={refazer}
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  alerta: {
    borderColor: cores.erro,
    backgroundColor: cores.erroFundo,
    gap: espacos.sm,
  },
  alertaTitulo: {
    fontSize: fontes.tamanho.lg,
    lineHeight: fontes.altura.lg,
    fontWeight: fontes.peso.extra,
    color: cores.erro,
  },
  alertaTexto: {
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    color: cores.texto,
  },
  especialidade: {
    fontSize: fontes.tamanho.xxl,
    lineHeight: fontes.altura.xxl,
    fontWeight: fontes.peso.extra,
    color: cores.primariaEscura,
  },
  frase: {
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    color: cores.texto,
  },
  justificativa: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
  },
  aviso: {
    fontSize: fontes.tamanho.xs,
    lineHeight: fontes.altura.sm,
    color: cores.textoSecundario,
    borderTopWidth: 1,
    borderTopColor: cores.borda,
    paddingTop: espacos.sm,
    marginTop: espacos.xs,
  },
});
