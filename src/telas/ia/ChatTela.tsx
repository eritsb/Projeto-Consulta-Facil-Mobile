import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Botao, Campo, Cartao, Tela, Toast } from '../../componentes';
import { useAuth } from '../../contexto/AuthContext';
import { enviarMensagemChat } from '../../servicos/ia';
import { cores, espacos, raios } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { ChatAutor, ChatPayload, ChatResposta } from '../../tipos/triagem';
import { abrirEspecialidades, irParaAtendimentoPorNome } from '../triagem/encaminhamento';
import { normalizarTexto } from '../triagem/utilidades';

type Mensagem = {
  id: string;
  autor: ChatAutor;
  texto: string;
};

const SAUDACAO =
  'Olá! Sou o assistente do Consulta Fácil. Me conte o que você está sentindo e eu posso sugerir um caminho de atendimento.';

const SUGESTOES = [
  'Estou com dor de cabeça',
  'Estou com febre e tosse',
  'Sinto dor no peito',
  'Quero marcar uma consulta',
];

let contadorMensagens = 0;

function novoId(prefixo: string): string {
  contadorMensagens += 1;
  return `${prefixo}-${contadorMensagens}`;
}

export function ChatTela() {
  const { token } = useAuth();
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    { id: 'saudacao', autor: 'assistente', texto: SAUDACAO },
  ]);
  const [entrada, setEntrada] = useState('');
  const [digitando, setDigitando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ultimaFalha, setUltimaFalha] = useState<string | null>(null);
  const [sugestao, setSugestao] = useState<ChatResposta | null>(null);
  const [encaminhando, setEncaminhando] = useState(false);
  const listaRef = useRef<FlatList<Mensagem>>(null);

  function historicoAtual(): ChatPayload['historico'] {
    return mensagens.map((mensagem) => ({
      autor: mensagem.autor,
      texto: mensagem.texto,
    }));
  }

  async function executarEnvio(
    texto: string,
    historico: ChatPayload['historico'],
    anexarPaciente: boolean,
  ) {
    setDigitando(true);
    setErro(null);
    setAviso(null);
    setSugestao(null);

    if (anexarPaciente) {
      const id = novoId('paciente');
      setMensagens((anterior) => [...anterior, { id, autor: 'paciente', texto }]);
    }

    try {
      const resposta = await enviarMensagemChat({ mensagem: texto, historico }, token);
      const id = novoId('assistente');
      setMensagens((anterior) => [
        ...anterior,
        { id, autor: 'assistente', texto: resposta.resposta },
      ]);
      setSugestao(resposta);
      setUltimaFalha(null);
    } catch (falha) {
      setErro(
        falha instanceof Error
          ? falha.message
          : 'Não foi possível responder agora. Tente novamente.',
      );
      setUltimaFalha(texto);
    } finally {
      setDigitando(false);
    }
  }

  function enviar() {
    const texto = entrada.trim();
    if (!texto || digitando) return;

    const historico = historicoAtual();
    setEntrada('');
    void executarEnvio(texto, historico, true);
  }

  function enviarSugestao(texto: string) {
    if (digitando) return;
    const historico = historicoAtual();
    setEntrada('');
    void executarEnvio(texto, historico, true);
  }

  function tentarNovamente() {
    if (!ultimaFalha || digitando) return;
    const historico = mensagens.slice(0, -1).map((mensagem) => ({
      autor: mensagem.autor,
      texto: mensagem.texto,
    }));
    void executarEnvio(ultimaFalha, historico, false);
  }

  async function verAtendimento() {
    if (!sugestao) return;

    setEncaminhando(true);
    setAviso(null);

    try {
      await irParaAtendimentoPorNome(sugestao.especialidade_sugerida, token);
    } catch (falha) {
      setAviso(
        falha instanceof Error
          ? falha.message
          : 'Não foi possível abrir as opções de atendimento.',
      );
      abrirEspecialidades();
    } finally {
      setEncaminhando(false);
    }
  }

  function ligarSamu() {
    void Linking.openURL('tel:192').catch(() => {});
  }

  const emergencia = useMemo(() => {
    if (!sugestao) return false;
    const texto = normalizarTexto(sugestao.resposta);
    return (
      texto.includes('pronto-socorro') ||
      texto.includes('samu') ||
      texto.includes('emergencia') ||
      texto.includes('desmaio') ||
      texto.includes('falta de ar')
    );
  }, [sugestao]);

  function renderizarMensagem({ item }: { item: Mensagem }) {
    const doPaciente = item.autor === 'paciente';

    return (
      <View
        style={[estilos.linhaMensagem, doPaciente ? estilos.linhaPaciente : null]}
      >
        <View
          accessible
          accessibilityLabel={`${doPaciente ? 'Você' : 'Assistente'}: ${item.texto}`}
          style={[
            estilos.balao,
            doPaciente ? estilos.balaoPaciente : estilos.balaoAssistente,
          ]}
        >
          <Text
            style={[
              estilos.textoBalao,
              doPaciente ? estilos.textoBalaoPaciente : null,
            ]}
          >
            {item.texto}
          </Text>
        </View>
      </View>
    );
  }

  const rodape = (
    <View style={estilos.rodape}>
      {aviso ? (
        <Toast mensagem={aviso} tom="erro" aoFechar={() => setAviso(null)} />
      ) : null}

      {erro ? (
        <>
          <Toast mensagem={erro} tom="erro" />
          <Botao
            titulo="Tentar novamente"
            variante="secundaria"
            compacto
            aoPressionar={tentarNovamente}
          />
        </>
      ) : null}

      {emergencia ? (
        <Cartao estilo={estilos.alerta}>
          <Text style={estilos.alertaTitulo}>Se for uma emergência</Text>
          <Text style={estilos.alertaTexto}>
            Procure o pronto-socorro mais próximo ou ligue para o SAMU 192.
          </Text>
          <Botao
            titulo="Ligar 192"
            variante="perigo"
            compacto
            aoPressionar={ligarSamu}
            rotuloAcessivel="Ligar para o SAMU no número 192"
          />
        </Cartao>
      ) : null}

      {!digitando && sugestao?.acao === 'agendar' ? (
        <Botao
          titulo="Ver opções de atendimento"
          aoPressionar={verAtendimento}
          carregando={encaminhando}
        />
      ) : null}

      {!digitando && sugestao?.acao === 'triagem' ? (
        <Botao
          titulo="Fazer triagem"
          aoPressionar={() => router.push('/(app)/triagem')}
        />
      ) : null}

      {!digitando && mensagens.length <= 2 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={estilos.listaSugestoes}
        >
          {SUGESTOES.map((texto) => (
            <Pressable
              key={texto}
              onPress={() => enviarSugestao(texto)}
              accessibilityRole="button"
              accessibilityLabel={`Enviar sugestão: ${texto}`}
              style={({ pressed }) => [
                estilos.chip,
                pressed ? estilos.pressionada : null,
              ]}
            >
              <Text style={estilos.chipTexto}>{texto}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={estilos.linhaEntrada}>
        <View style={estilos.campoEntrada}>
          <Campo
            valor={entrada}
            aoMudar={setEntrada}
            placeholder="Escreva sua mensagem"
            rotuloAcessivel="Mensagem para o assistente"
            aoEnviar={enviar}
            multiline
            numeroLinhas={2}
            maxLength={500}
          />
        </View>
        <Botao
          titulo="Enviar"
          compacto
          aoPressionar={enviar}
          desabilitado={!entrada.trim() || digitando}
        />
      </View>
    </View>
  );

  return (
    <Tela
      titulo="Assistente de orientação"
      subtitulo="Converse com o assistente sobre o que você está sentindo."
      aoVoltar={() => router.back()}
      rolagem={false}
      rodape={rodape}
    >
      <FlatList
        ref={listaRef}
        style={estilos.lista}
        data={mensagens}
        keyExtractor={(item) => item.id}
        renderItem={renderizarMensagem}
        contentContainerStyle={estilos.conteudoLista}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() =>
          listaRef.current?.scrollToEnd({ animated: true })
        }
        ListHeaderComponent={
          <Toast
            mensagem="As orientações do assistente não substituem avaliação médica e não são um diagnóstico."
            tom="aviso"
          />
        }
        ListFooterComponent={
          digitando ? (
            <View
              style={estilos.digitando}
              accessibilityLiveRegion="polite"
              accessibilityLabel="Assistente digitando"
            >
              <ActivityIndicator size="small" color={cores.primaria} />
              <Text style={estilos.textoDigitando}>Assistente digitando...</Text>
            </View>
          ) : undefined
        }
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  lista: {
    flex: 1,
  },
  conteudoLista: {
    gap: espacos.sm,
    paddingBottom: espacos.md,
  },
  linhaMensagem: {
    flexDirection: 'row',
  },
  linhaPaciente: {
    justifyContent: 'flex-end',
  },
  balao: {
    maxWidth: '85%',
    borderRadius: raios.lg,
    paddingHorizontal: espacos.md,
    paddingVertical: espacos.sm,
    borderWidth: 1,
  },
  balaoAssistente: {
    backgroundColor: cores.superficie,
    borderColor: cores.borda,
  },
  balaoPaciente: {
    backgroundColor: cores.primaria,
    borderColor: cores.primaria,
  },
  textoBalao: {
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    color: cores.texto,
  },
  textoBalaoPaciente: {
    color: cores.superficie,
  },
  digitando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacos.sm,
    paddingVertical: espacos.sm,
  },
  textoDigitando: {
    fontSize: fontes.tamanho.sm,
    color: cores.textoSecundario,
  },
  rodape: {
    gap: espacos.sm,
  },
  alerta: {
    borderColor: cores.erro,
    backgroundColor: cores.erroFundo,
  },
  alertaTitulo: {
    fontSize: fontes.tamanho.md,
    fontWeight: fontes.peso.extra,
    color: cores.erro,
  },
  alertaTexto: {
    fontSize: fontes.tamanho.sm,
    lineHeight: fontes.altura.md,
    color: cores.texto,
  },
  listaSugestoes: {
    gap: espacos.sm,
    paddingVertical: espacos.xs,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: espacos.md,
    borderRadius: raios.pill,
    borderWidth: 1,
    borderColor: cores.bordaForte,
    backgroundColor: cores.superficie,
  },
  chipTexto: {
    fontSize: fontes.tamanho.sm,
    fontWeight: fontes.peso.medio,
    color: cores.primariaEscura,
  },
  pressionada: {
    opacity: 0.8,
  },
  linhaEntrada: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: espacos.sm,
  },
  campoEntrada: {
    flex: 1,
  },
});
