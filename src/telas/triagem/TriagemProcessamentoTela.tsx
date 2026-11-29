import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao, Cartao, EstadoErro, Tela, Toast } from '../../componentes';
import { useAuth } from '../../contexto/AuthContext';
import { analisarTriagem } from '../../servicos/ia';
import { salvarTriagem } from '../../servicos/triagem';
import { cores, espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import { useTriagem } from './contexto';
import { payloadCompleto } from './opcoes';

type EstadoProcessamento = 'processando' | 'erro';

export function TriagemProcessamentoTela() {
  const { token } = useAuth();
  const {
    payload,
    definirRecomendacao,
    definirAvisoSalvamento,
  } = useTriagem();
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<EstadoProcessamento>('processando');
  const [mensagemErro, setMensagemErro] = useState('');

  useEffect(() => {
    if (!payload || !payloadCompleto(payload)) {
      router.replace('/(app)/triagem/perguntas');
      return;
    }

    let ativo = true;

    (async () => {
      try {
        const recomendacao = await analisarTriagem(payload, token);
        if (!ativo) return;

        definirRecomendacao(recomendacao);

        try {
          await salvarTriagem(payload, token);
        } catch {
          if (ativo) {
            definirAvisoSalvamento(
              'Não foi possível registrar sua triagem agora, mas você pode continuar.',
            );
          }
        }

        if (!ativo) return;
        router.replace('/(app)/triagem/resultado');
      } catch (falha) {
        if (!ativo) return;
        setEstado('erro');
        setMensagemErro(
          falha instanceof Error
            ? falha.message
            : 'Não foi possível analisar suas respostas.',
        );
      }
    })();

    return () => {
      ativo = false;
    };
  }, [
    payload,
    token,
    tentativa,
    definirRecomendacao,
    definirAvisoSalvamento,
  ]);

  function revisarRespostas() {
    router.replace('/(app)/triagem/perguntas');
  }

  return (
    <Tela
      titulo="Analisando suas respostas"
      subtitulo="Aguarde enquanto preparamos uma orientação para você."
      aoVoltar={() => router.back()}
    >
      {estado === 'erro' ? (
        <>
          <EstadoErro
            mensagem={mensagemErro}
            aoTentarNovamente={() => {
              setEstado('processando');
              setMensagemErro('');
              setTentativa((atual) => atual + 1);
            }}
          />
          <Botao
            titulo="Revisar respostas"
            variante="secundaria"
            aoPressionar={revisarRespostas}
          />
        </>
      ) : (
        <>
          <Toast
            mensagem="Estamos analisando suas respostas. Isso leva só alguns segundos."
            tom="info"
          />
          <Cartao>
            <View style={estilos.centro} accessibilityLiveRegion="polite">
              <ActivityIndicator size="large" color={cores.primaria} />
              <Text style={estilos.titulo}>Estamos analisando suas respostas</Text>
              <Text style={estilos.texto}>
                Em instantes você verá uma especialidade sugerida, sem diagnóstico.
              </Text>
            </View>
          </Cartao>
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  centro: {
    alignItems: 'center',
    gap: espacos.sm,
    paddingVertical: espacos.lg,
  },
  titulo: {
    fontSize: fontes.tamanho.lg,
    lineHeight: fontes.altura.lg,
    fontWeight: fontes.peso.forte,
    color: cores.texto,
    textAlign: 'center',
  },
  texto: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
    textAlign: 'center',
  },
});
