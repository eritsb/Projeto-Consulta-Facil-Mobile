import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Botao, Cartao, Tela, Toast } from '../../componentes';
import { cores, espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import { useTriagem } from './contexto';
import { AVISO_LEGAL } from './utilidades';

export function TriagemIntroTela() {
  const { limpar } = useTriagem();

  function comecar() {
    limpar();
    router.push('/(app)/triagem/perguntas');
  }

  return (
    <Tela
      titulo="Vamos entender o que você precisa"
      subtitulo="Responda algumas perguntas rápidas sobre o que está sentindo."
      aoVoltar={() => router.back()}
    >
      <Toast mensagem={AVISO_LEGAL} tom="aviso" />

      <Cartao>
        <Text style={estilos.titulo} accessibilityRole="header">
          Como funciona
        </Text>
        <Text style={estilos.texto}>
          Vamos perguntar sobre sintomas, localização, duração e intensidade.
        </Text>
        <Text style={estilos.texto}>
          Ao final, você verá uma especialidade sugerida e poderá escolher onde se atender.
        </Text>
        <Text style={estilos.texto}>
          Seus dados de saúde ficam salvos apenas neste aparelho e são apagados ao concluir.
        </Text>
      </Cartao>

      <Botao titulo="Começar" aoPressionar={comecar} rotuloAcessivel="Começar triagem" />

      <Botao
        titulo="Conversar no chat"
        variante="secundaria"
        aoPressionar={() => router.push('/(app)/ia/chat')}
        rotuloAcessivel="Conversar com o assistente de orientação"
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  titulo: {
    fontSize: fontes.tamanho.lg,
    lineHeight: fontes.altura.lg,
    fontWeight: fontes.peso.extra,
    color: cores.texto,
  },
  texto: {
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    color: cores.textoSecundario,
    marginTop: espacos.xs,
  },
});
