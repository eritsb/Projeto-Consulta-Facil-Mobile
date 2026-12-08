// Pré-triagem: apresentação e relato em áudio. As perguntas (sintomas, local, duração e nível de dor)
// acontecem no chat do assistente (Assistente.tsx), que usa a IA do backend.
// O áudio é transcrito em POST /audio/transcrever e o texto vai para o assistente.

import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from 'expo-audio';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Seta } from '../../componentes/basicos';
import { Tela } from '../../componentes/navegacao';
import { usePaciente } from '../../contexto/PacienteContext';
import { transcreverAudio } from '../../servicos/triagem';
import { estilos, useEstilos, useTema } from '../../tema/TemaContext';

const AZUL = '#00b7d3';

type TelaTriagem = 'apresentacao' | 'audio';
type EstadoGravacao = 'inicial' | 'solicitando' | 'gravando' | 'finalizando' | 'concluida';

function formatarTempo(total: number) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function sair() {
  if (router.canGoBack()) router.back();
  else router.replace('/paciente/inicio');
}

export function PreTriagemTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);

  const { usuario } = usePaciente();
  const [tela, setTela] = useState<TelaTriagem>('apresentacao');
  const [relatoAudio, setRelatoAudio] = useState('');
  const [transcrevendo, setTranscrevendo] = useState(false);

  // ---------- Gravação ----------
  const gravador = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [estadoGravacao, setEstadoGravacao] = useState<EstadoGravacao>('inicial');
  const [segundos, setSegundos] = useState(0);
  const [uriAudio, setUriAudio] = useState<string | null>(null);
  const [erroAudio, setErroAudio] = useState('');
  const intervalo = useRef<ReturnType<typeof setInterval> | null>(null);
  const reprodutor = useAudioPlayer(uriAudio ? { uri: uriAudio } : null);
  const statusReprodutor = useAudioPlayerStatus(reprodutor);

  function pararContador() {
    if (intervalo.current) {
      clearInterval(intervalo.current);
      intervalo.current = null;
    }
  }

  async function iniciarGravacao() {
    setErroAudio('');
    setSegundos(0);
    setEstadoGravacao('solicitando');
    try {
      const permissao = await requestRecordingPermissionsAsync();
      if (!permissao.granted) {
        setEstadoGravacao('inicial');
        setErroAudio('Permissão para usar o microfone negada. Autorize o acesso nas configurações do celular.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await gravador.prepareToRecordAsync();
      gravador.record();
      setEstadoGravacao('gravando');
      intervalo.current = setInterval(() => setSegundos((n) => n + 1), 1000);
    } catch (e) {
      pararContador();
      setEstadoGravacao('inicial');
      setErroAudio(e instanceof Error && e.message ? e.message : 'Não foi possível acessar o microfone.');
    }
  }

  async function pararGravacao() {
    pararContador();
    setEstadoGravacao('finalizando');
    try {
      await gravador.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (!gravador.uri) throw new Error('Não foi possível salvar a gravação.');
      setUriAudio(gravador.uri);
      setEstadoGravacao('concluida');
    } catch (e) {
      setErroAudio(e instanceof Error && e.message ? e.message : 'Ocorreu um erro durante a gravação.');
      setEstadoGravacao('inicial');
    }
  }

  async function gravarNovamente() {
    pararContador();
    try {
      if (gravador.isRecording) await gravador.stop();
      reprodutor.pause();
    } catch {
      // nada a fazer
    }
    setUriAudio(null);
    setSegundos(0);
    setErroAudio('');
    setEstadoGravacao('inicial');
  }

  function alternarReproducao() {
    if (statusReprodutor.playing) {
      reprodutor.pause();
      return;
    }
    if (statusReprodutor.duration > 0 && statusReprodutor.currentTime >= statusReprodutor.duration - 0.1) {
      reprodutor.seekTo(0);
    }
    reprodutor.play();
  }

  // Ao sair da tela: para a gravação e o contador
  useEffect(
    () => () => {
      if (intervalo.current) clearInterval(intervalo.current);
    },
    [],
  );

  // ---------- Fluxo ----------

  function abrirAssistente(relato?: string) {
    router.push({
      pathname: '/paciente/assistente',
      params: relato ? { relato } : {},
    });
  }

  async function enviarAudio() {
    if (!uriAudio) return;
    setErroAudio('');
    setTranscrevendo(true);
    try {
      const texto = await transcreverAudio(uriAudio, usuario.token ?? null);
      const relato = [texto, relatoAudio.trim()].filter(Boolean).join(' ');
      abrirAssistente(relato);
    } catch (e) {
      setErroAudio(e instanceof Error ? e.message : 'Não foi possível transcrever o áudio.');
    } finally {
      setTranscrevendo(false);
    }
  }

  const voltar = useCallback(() => {
    if (tela === 'apresentacao') return sair();
    gravarNovamente();
    setTela('apresentacao');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela]);

  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
        voltar();
        return true;
      });
      return () => assinatura.remove();
    }, [voltar]),
  );

  const titulo = tela === 'audio' ? 'Falar sobre o que sinto' : '';

  return (
    <Tela fundo="#effbfc" fundoTopo="#ffffff">
      <View style={s.cabecalho}>
        <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={5} style={s.botaoVoltar}>
          <Seta cor="#15233b" tamanho={9} />
        </Pressable>
        <Text style={[tema.t(14, '700', '#15233b'), { flex: 1, textAlign: 'center', marginRight: 34 }]} accessibilityRole="header">
          {titulo}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
          {tela === 'apresentacao' ? (
            <>
              <View style={s.centro}>
                <View style={s.ilustracao}>
                  <Text style={tema.t(32)}>🩺</Text>
                </View>
                <Text style={s.h1} accessibilityRole="header">
                  Vamos entender o que você precisa
                </Text>
                <Text style={[s.p, { textAlign: 'center' }]}>Responda algumas perguntas para encontrarmos um possível caminho para o seu atendimento.</Text>
                <View style={s.alerta}>
                  <Text style={s.alertaTexto}>
                    ⚠️ Esta orientação não substitui a avaliação de um profissional de saúde. Não fornecemos diagnósticos médicos.
                  </Text>
                </View>
                <Text style={tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#94a6b8')}>◷ Leva cerca de 2 minutos</Text>
              </View>
              <View style={s.botoes}>
                <BotaoTriagem texto="Conversar com o assistente" aoPressionar={() => abrirAssistente()} />
                <BotaoTriagem secundario texto="🎙️ Falar sobre o que estou sentindo" aoPressionar={() => setTela('audio')} />
                <Pressable
                  onPress={() => router.push('/paciente/triagens')}
                  accessibilityRole="button"
                  style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={[tema.t(14, '700', tema.alto ? tema.cores.primaria : AZUL), { textDecorationLine: 'underline' }]}>
                    📋 Ver minhas pré-triagens
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {tela === 'audio' ? (
            <>
              <View style={s.centro}>
                <View style={s.ilustracao}>
                  <Text style={tema.t(32)}>🎙️</Text>
                </View>
                <Text style={s.h2}>Falar sobre o que sinto</Text>

                {estadoGravacao === 'inicial' ? (
                  <>
                    <Text style={[s.p, { textAlign: 'center' }]}>
                      Conte com suas próprias palavras o que você está sentindo. Procure um ambiente silencioso.
                    </Text>
                    <Pressable onPress={iniciarGravacao} accessibilityRole="button" accessibilityLabel="Iniciar gravação" style={s.microfone}>
                      <Text style={tema.t(48)}>🎙️</Text>
                    </Pressable>
                    <Text style={s.instrucao}>Toque no microfone para começar</Text>
                  </>
                ) : null}

                {estadoGravacao === 'solicitando' ? <Text style={s.p}>Solicitando acesso ao microfone...</Text> : null}

                {estadoGravacao === 'gravando' ? (
                  <>
                    <Text style={s.p}>Estamos gravando seu relato.</Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                      }}
                      accessibilityLiveRegion="polite"
                    >
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          backgroundColor: '#ef4444',
                        }}
                      />
                      <Text style={tema.t(32, '700', '#15233b')}>{formatarTempo(segundos)}</Text>
                    </View>
                    <Ondas segundos={segundos} />
                    <Pressable onPress={pararGravacao} accessibilityRole="button" accessibilityLabel="Parar gravação" style={s.parar}>
                      <View
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 4,
                          backgroundColor: '#ffffff',
                        }}
                      />
                    </Pressable>
                    <Text style={s.instrucao}>Toque para parar a gravação</Text>
                  </>
                ) : null}

                {estadoGravacao === 'finalizando' ? <Text style={s.p}>Finalizando a gravação...</Text> : null}

                {estadoGravacao === 'concluida' ? (
                  <>
                    <View style={s.sucessoAudio}>
                      <Text style={tema.t(35, '400', '#16a34a')}>✓</Text>
                    </View>
                    <Text style={s.h2}>Gravação concluída!</Text>
                    <Text style={s.p}>Seu áudio de {formatarTempo(segundos)} foi gravado.</Text>
                    <Pressable
                      onPress={alternarReproducao}
                      accessibilityRole="button"
                      accessibilityLabel={statusReprodutor.playing ? 'Pausar áudio' : 'Ouvir áudio'}
                      style={s.reprodutor}
                    >
                      <View style={s.reprodutorBotao}>
                        <Text style={tema.t(16, '700', '#ffffff')}>{statusReprodutor.playing ? '❚❚' : '▶'}</Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: '#e0eaf1',
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            height: 4,
                            backgroundColor: AZUL,
                            width: `${statusReprodutor.duration > 0 ? Math.min(100, (statusReprodutor.currentTime / statusReprodutor.duration) * 100) : 0}%`,
                          }}
                        />
                      </View>
                      <Text style={tema.t(12, '600', '#15233b')}>{formatarTempo(Math.floor(statusReprodutor.currentTime || 0))}</Text>
                    </Pressable>
                    <BotaoTriagem secundario texto="🎙️ Gravar novamente" aoPressionar={gravarNovamente} />
                  </>
                ) : null}

                {erroAudio ? (
                  <Text style={[s.p, { color: '#dc2626', textAlign: 'center' }]} accessibilityRole="alert">
                    {erroAudio}
                  </Text>
                ) : null}
              </View>

              <View style={s.botoes}>
                {estadoGravacao === 'concluida' ? (
                  <BotaoTriagem
                    texto={transcrevendo ? 'Transcrevendo seu áudio...' : 'Enviar relato ao assistente'}
                    desabilitado={transcrevendo}
                    aoPressionar={enviarAudio}
                  />
                ) : null}
                {estadoGravacao === 'inicial' ? (
                  <>
                    <Text style={s.label}>Prefere escrever?</Text>
                    <TextInput
                      style={[s.area, { minHeight: 110 }]}
                      multiline
                      maxLength={500}
                      placeholder="Descreva o que você está sentindo..."
                      placeholderTextColor={tema.cores.placeholder}
                      value={relatoAudio}
                      onChangeText={setRelatoAudio}
                      accessibilityLabel="Relato por escrito"
                      textAlignVertical="top"
                    />
                    <BotaoTriagem
                      texto="Enviar relato ao assistente"
                      desabilitado={!relatoAudio.trim()}
                      aoPressionar={() => relatoAudio.trim() && abrirAssistente(relatoAudio.trim())}
                    />
                  </>
                ) : null}
              </View>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Tela>
  );
}

// Barras que sobem e descem durante a gravação (muda a cada segundo, sem animação contínua)
function Ondas({ segundos }: { segundos: number }) {
  return (
    <View
      style={{
        height: 70,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
      }}
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: 13 }, (_, i) => {
        const altura = 12 + (((i * 7 + segundos * 11) % 13) / 12) * 46;
        return (
          <View
            key={i}
            style={{
              width: 5,
              height: altura,
              borderRadius: 10,
              backgroundColor: AZUL,
            }}
          />
        );
      })}
    </View>
  );
}

function BotaoTriagem({
  texto,
  aoPressionar,
  secundario,
  desabilitado,
}: {
  texto: string;
  aoPressionar: () => void;
  secundario?: boolean;
  desabilitado?: boolean;
}) {
  const tema = useTema();
  const azul = tema.alto ? tema.cores.primaria : AZUL;
  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(desabilitado) }}
      style={({ pressed }) => ({
        minHeight: 46,
        width: '100%',
        padding: 12,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: secundario ? (tema.alto ? tema.cores.primaria : '#8fe4ef') : azul,
        backgroundColor: secundario ? 'transparent' : azul,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: desabilitado ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={[tema.t(13, '700', secundario ? (tema.alto ? tema.cores.primaria : '#007d9b') : '#ffffff'), { textAlign: 'center' }]}>{texto}</Text>
    </Pressable>
  );
}

const criarEstilos = estilos((tema) => ({
  cabecalho: {
    height: 60,
    paddingVertical: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#ffffff',
  },
  botaoVoltar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  conteudo: {
    flexGrow: 1,
    paddingTop: 20,
    paddingHorizontal: 22,
    paddingBottom: 24,
  },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  ilustracao: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e4faff',
    alignSelf: 'center',
  },
  h1: { ...tema.t(23, '700', '#15233b', 1.3), textAlign: 'center' },
  h2: tema.t(19, '700', '#15233b', 1.4),
  p: tema.t(13, '400', tema.alto ? tema.cores.textoSuave : '#7087a2', 1.6),
  alerta: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#ffd66b',
    borderRadius: 10,
    backgroundColor: '#fffdf4',
  },
  alertaTexto: tema.t(12, '400', tema.alto ? '#7c4a03' : '#b86d0c', 1.5),
  botoes: { gap: 10, marginTop: 'auto', paddingTop: 24 },
  label: tema.t(12, '600', '#15233b'),
  area: {
    padding: 14,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e2eaf1',
    borderRadius: 11,
    backgroundColor: '#ffffff',
    ...tema.t(13, '400', '#263b59'),
  },
  microfone: {
    width: 110,
    height: 110,
    borderRadius: 55,
    marginTop: 25,
    marginBottom: 10,
    backgroundColor: AZUL,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 12,
    borderColor: '#d7f5fa',
  },
  instrucao: tema.t(12, '400', tema.cores.textoClaro),
  parar: {
    width: 95,
    height: 95,
    borderRadius: 48,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sucessoAudio: {
    width: 65,
    height: 65,
    borderRadius: 33,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reprodutor: {
    width: '100%',
    marginVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 30,
    backgroundColor: '#f1f3f4',
    minHeight: 54,
  },
  reprodutorBotao: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: AZUL,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
