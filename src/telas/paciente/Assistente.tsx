// Assistente Consulta Fácil: chat com a IA do backend (POST /triagens/chat) e pré-triagem guiada
// (sintomas, local, duração e nível de dor) analisada em POST /triagens.

import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Seta } from '../../componentes/basicos';
import { Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { usePaciente } from '../../contexto/PacienteContext';
import { iconeDaEspecialidade } from '../../servicos/catalogo';
import { semAcento } from '../../servicos/http';
import {
  analisarTriagem,
  conversarComAssistente,
  FAIXAS_ETARIAS,
  faixaEtariaDe,
  transcreverAudio,
  type MensagemHistorico,
  type ResultadoTriagem,
} from '../../servicos/triagem';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';
import { abrirConsulta } from './Listas';

const AZUL = '#00b7d3';
const AZUL_TEXTO = '#007d9b';
const BORDA_CHIP = '#8fe4ef';
const TEXTO = '#263b59';
const TITULO = '#15233b';

// ---------- Opções da pré-triagem guiada ----------

const SINTOMAS: [string, string][] = [
  ['🤕', 'Dor'],
  ['🌡️', 'Febre'],
  ['🤧', 'Tosse'],
  ['🥵', 'Cansaço excessivo'],
  ['🔎', 'Alteração na pele'],
  ['🫁', 'Falta de ar'],
  ['💫', 'Tontura / desmaio'],
  ['🤢', 'Enjoo / vômito'],
];
const LOCAIS: [string, string][] = [
  ['🧠', 'Cabeça / pescoço'],
  ['🫀', 'Peito / tórax'],
  ['🧍', 'Abdômen'],
  ['🦵', 'Braços / pernas'],
  ['🦴', 'Costas'],
  ['✋', 'Pele (todo o corpo)'],
  ['❓', 'Não tenho certeza'],
];
const DURACOES: [string, string][] = [
  ['⚡', 'Começou hoje'],
  ['🗓️', 'Há alguns dias'],
  ['🗓️', 'Há algumas semanas'],
  ['🗓️', 'Há alguns meses'],
  ['❓', 'Não tenho certeza'],
];
const NIVEIS_DOR = [
  { emoji: '😌', rotulo: 'Muito leve', fundo: '#dcfce7', cor: '#166534' },
  { emoji: '🙂', rotulo: 'Leve', fundo: '#efffc9', cor: '#3f6212' },
  { emoji: '😐', rotulo: 'Moderada', fundo: '#fff7bd', cor: '#854d0e' },
  { emoji: '😣', rotulo: 'Intensa', fundo: '#ffead3', cor: '#9a3412' },
  { emoji: '😖', rotulo: 'Muito intensa', fundo: '#ffe0e3', cor: '#9f1239' },
];

const ATALHOS = ['Agendar consulta', 'Ver minhas consultas', 'Encontrar clínica', 'Orientação de saúde'];

// ---------- Tipos da conversa ----------

type Cartao =
  | { tipo: 'especialidades' }
  | { tipo: 'sintomas' }
  | {
      tipo: 'escolha';
      titulo: string;
      opcoes: [string, string][];
      campo: 'localizacao' | 'duracao' | 'faixa';
    }
  | { tipo: 'dor' }
  | { tipo: 'resultado'; resultado: ResultadoTriagem; alerta: boolean }
  | { tipo: 'sugestao'; especialidade: string; justificativa: string }
  | { tipo: 'agendar'; especialidade: string }
  | { tipo: 'consultas' }
  | { tipo: 'clinicas' }
  | { tipo: 'tentar'; texto: string };

type Mensagem = {
  id: number;
  autor: 'assistente' | 'paciente';
  texto?: string;
  hora: Date | null; // null = "Agora" (mensagem de boas-vindas)
  cartao?: Cartao;
  opcoes?: string[];
  respondida?: boolean; // cartões e atalhos ficam desativados depois de usados
  ia?: boolean; // texto que veio da IA (entra no histórico)
};

type Etapa = 'livre' | 'especialidade' | 'sintomas' | 'localizacao' | 'duracao' | 'dor' | 'faixa' | 'observacoes' | 'analisando';

type Triagem = {
  sintomas: string[];
  localizacao: string;
  duracao: string;
  intensidade: number;
  faixa: string;
};
const TRIAGEM_VAZIA: Triagem = {
  sintomas: [],
  localizacao: '',
  duracao: '',
  intensidade: 0,
  faixa: '',
};

const BOAS_VINDAS =
  'Olá! 👋 Sou o assistente virtual do Consulta Fácil. Você pode pedir para agendar, consultar, remarcar ou cancelar uma consulta sem sair desta conversa. Se preferir, me conte o que está sentindo.';

function horaTexto(hora: Date | null) {
  if (!hora) return 'Agora';
  return `${String(hora.getHours()).padStart(2, '0')}:${String(hora.getMinutes()).padStart(2, '0')}`;
}

function sair() {
  if (router.canGoBack()) router.back();
  else router.replace('/paciente/inicio');
}

export function AssistenteTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario, paciente, especialidades, consultasAgendadas, catalogo } = usePaciente();
  const token = usuario.token ?? null;
  const params = useLocalSearchParams<{ relato?: string; inicio?: string }>();

  const proximoId = useRef(1);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState('');
  const [digitando, setDigitando] = useState(false);
  const [etapa, setEtapa] = useState<Etapa>('livre');
  const [triagem, setTriagem] = useState<Triagem>(TRIAGEM_VAZIA);
  const [sintomasMarcados, setSintomasMarcados] = useState<string[]>([]);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const mensagensAtuais = useRef<Mensagem[]>([]);
  useEffect(() => {
    mensagensAtuais.current = mensagens;
  }, [mensagens]);

  const faixaDoCadastro = faixaEtariaDe(paciente?.dataNascimento || usuario.dataNascimento || '');

  // ---------- Mensagens ----------

  const adicionar = useCallback((nova: Omit<Mensagem, 'id' | 'hora'> & { hora?: Date | null }) => {
    const id = proximoId.current++;
    setMensagens((lista) => [...lista, { hora: new Date(), ...nova, id }]);
    return id;
  }, []);

  // Desativa os atalhos e cartões anteriores para a conversa seguir em frente
  const fecharInterativos = useCallback(() => {
    setMensagens((lista) => lista.map((m) => (m.cartao || m.opcoes ? { ...m, respondida: true } : m)));
  }, []);

  const historico = useCallback(
    (lista: Mensagem[]): MensagemHistorico[] =>
      lista
        .filter((m) => m.texto && (m.autor === 'paciente' || m.ia))
        .map((m) => ({
          role: m.autor === 'paciente' ? 'user' : 'assistant',
          content: m.texto as string,
        })),
    [],
  );

  // ---------- IA ----------

  const perguntarIA = useCallback(
    async (pergunta: string, anteriores: Mensagem[]) => {
      setDigitando(true);
      try {
        const r = await conversarComAssistente(pergunta, historico(anteriores), token);
        adicionar({ autor: 'assistente', texto: r.resposta, ia: true });
        if (r.especialidade && r.confianca >= 50) {
          adicionar({
            autor: 'assistente',
            cartao: {
              tipo: 'sugestao',
              especialidade: r.especialidade,
              justificativa: r.justificativa,
            },
          });
        }
      } catch (e) {
        adicionar({
          autor: 'assistente',
          texto: e instanceof Error ? e.message : 'Não consegui responder agora.',
          cartao: { tipo: 'tentar', texto: pergunta },
        });
      } finally {
        setDigitando(false);
      }
    },
    [adicionar, historico, token],
  );

  // ---------- Início da conversa ----------

  const iniciar = useCallback((usarRelato: boolean) => {
    proximoId.current = 1;
    const boasVindas: Mensagem = {
      id: proximoId.current++,
      autor: 'assistente',
      texto: BOAS_VINDAS,
      hora: null,
      opcoes: ATALHOS,
    };
    setMensagens([boasVindas]);
    setEtapa('livre');
    setTriagem(TRIAGEM_VAZIA);
    setSintomasMarcados([]);
    setTexto('');
    const relato = usarRelato && typeof params.relato === 'string' ? params.relato.trim() : '';
    if (relato) {
      const minha: Mensagem = {
        id: proximoId.current++,
        autor: 'paciente',
        texto: relato,
        hora: new Date(),
      };
      setMensagens([{ ...boasVindas, respondida: true }, minha]);
      perguntarIA(relato, [boasVindas]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const abrir = useCallback(() => iniciar(true), [iniciar]);
  useCarregarAoAbrir(abrir);

  useEffect(() => {
    const t = setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [mensagens.length, digitando]);

  // ---------- Fluxos ----------

  function comecarTriagem() {
    setTriagem(TRIAGEM_VAZIA);
    setSintomasMarcados([]);
    setEtapa('sintomas');
    adicionar({
      autor: 'assistente',
      texto:
        'Vou te fazer algumas perguntas rápidas para entender o que você está sentindo. O que você está sentindo? Marque um ou mais sintomas, ou escreva com suas palavras.',
      cartao: { tipo: 'sintomas' },
    });
  }

  function perguntarLocal() {
    setEtapa('localizacao');
    adicionar({
      autor: 'assistente',
      texto: 'Em qual parte do corpo você sente isso?',
      cartao: {
        tipo: 'escolha',
        titulo: 'Local',
        opcoes: LOCAIS,
        campo: 'localizacao',
      },
    });
  }

  function perguntarDuracao() {
    setEtapa('duracao');
    adicionar({
      autor: 'assistente',
      texto: 'Há quanto tempo você está sentindo isso?',
      cartao: {
        tipo: 'escolha',
        titulo: 'Duração',
        opcoes: DURACOES,
        campo: 'duracao',
      },
    });
  }

  function perguntarDor() {
    setEtapa('dor');
    adicionar({
      autor: 'assistente',
      texto: 'De 1 a 5, qual o nível de dor ou desconforto que você sente agora?',
      cartao: { tipo: 'dor' },
    });
  }

  function perguntarFaixaOuObservacoes(atual: Triagem) {
    if (!atual.faixa) {
      setEtapa('faixa');
      adicionar({
        autor: 'assistente',
        texto: 'Qual é a sua faixa de idade?',
        cartao: {
          tipo: 'escolha',
          titulo: 'Faixa etária',
          opcoes: FAIXAS_ETARIAS.map((f) => ['👤', f]),
          campo: 'faixa',
        },
      });
      return;
    }
    setEtapa('observacoes');
    adicionar({
      autor: 'assistente',
      texto:
        'Quer contar mais alguma coisa? Por exemplo: se piora à noite, se é gestante ou se tem alguma condição de saúde. Escreva abaixo ou toque em "Pular".',
      opcoes: ['Pular'],
    });
  }

  async function concluirTriagem(dados: Triagem, observacoes: string) {
    setEtapa('analisando');
    setDigitando(true);
    const alerta = dados.intensidade === 5 && (dados.sintomas.includes('Falta de ar') || dados.localizacao === 'Peito / tórax');
    try {
      const resultado = await analisarTriagem(
        {
          sintomas: dados.sintomas,
          localizacao: dados.localizacao,
          duracao_sintomas: dados.duracao,
          intensidade: dados.intensidade,
          faixa_etaria: dados.faixa,
          observacoes,
        },
        token,
      );
      adicionar({
        autor: 'assistente',
        texto: 'Pronto! Analisei suas respostas. Veja a orientação:',
        cartao: { tipo: 'resultado', resultado, alerta },
      });
      setEtapa('livre');
      adicionar({
        autor: 'assistente',
        texto: 'Posso ajudar em mais alguma coisa?',
        opcoes: ATALHOS,
      });
    } catch (e) {
      setEtapa('observacoes');
      adicionar({
        autor: 'assistente',
        texto: e instanceof Error ? e.message : 'Não foi possível analisar agora.',
        opcoes: ['Tentar análise novamente', 'Recomeçar pré-triagem'],
      });
    } finally {
      setDigitando(false);
    }
  }

  function mostrarEspecialidades() {
    setEtapa('especialidade');
    adicionar({
      autor: 'assistente',
      texto: 'Qual especialidade você procura? Você também pode escrever o nome.',
      cartao: { tipo: 'especialidades' },
    });
  }

  function escolherEspecialidade(nome: string) {
    fecharInterativos();
    setEtapa('livre');
    adicionar({ autor: 'paciente', texto: nome });
    adicionar({
      autor: 'assistente',
      texto: `Ótimo! Vou abrir o agendamento de ${nome} para você escolher a clínica, o profissional e o horário.`,
      cartao: { tipo: 'agendar', especialidade: nome },
    });
  }

  function atalho(opcao: string) {
    fecharInterativos();
    adicionar({ autor: 'paciente', texto: opcao });
    if (opcao === 'Agendar consulta') return mostrarEspecialidades();
    if (opcao === 'Orientação de saúde' || opcao === 'Recomeçar pré-triagem') return comecarTriagem();
    if (opcao === 'Pular') return concluirTriagem(triagem, '');
    if (opcao === 'Tentar análise novamente') return concluirTriagem(triagem, '');
    if (opcao === 'Ver minhas consultas') {
      setEtapa('livre');
      adicionar({
        autor: 'assistente',
        texto:
          consultasAgendadas.length > 0
            ? 'Estas são suas próximas consultas. Toque em uma para ver detalhes, remarcar ou cancelar.'
            : 'Você não tem consultas agendadas no momento.',
        cartao: consultasAgendadas.length > 0 ? { tipo: 'consultas' } : undefined,
        opcoes: consultasAgendadas.length > 0 ? undefined : ['Agendar consulta'],
      });
      return;
    }
    if (opcao === 'Encontrar clínica') {
      setEtapa('livre');
      const ativas = catalogo?.clinicas ?? [];
      adicionar({
        autor: 'assistente',
        texto:
          ativas.length > 0 ? 'Estas são as clínicas atendidas pelo Consulta Fácil:' : 'Não consegui carregar as clínicas agora. Tente novamente em instantes.',
        cartao: ativas.length > 0 ? { tipo: 'clinicas' } : undefined,
        opcoes: ['Agendar consulta'],
      });
    }
  }

  function confirmarSintomas(extras: string[] = []) {
    const lista = [...sintomasMarcados, ...extras].filter(Boolean);
    if (lista.length === 0) return;
    fecharInterativos();
    adicionar({ autor: 'paciente', texto: lista.join(', ') });
    setTriagem((t) => ({ ...t, sintomas: lista }));
    perguntarLocal();
  }

  function escolherOpcao(campo: 'localizacao' | 'duracao' | 'faixa', valor: string) {
    fecharInterativos();
    adicionar({ autor: 'paciente', texto: valor });
    if (campo === 'localizacao') {
      setTriagem((t) => ({ ...t, localizacao: valor }));
      perguntarDuracao();
    } else if (campo === 'duracao') {
      setTriagem((t) => ({ ...t, duracao: valor }));
      perguntarDor();
    } else {
      const atual = { ...triagem, faixa: valor };
      setTriagem(atual);
      perguntarFaixaOuObservacoes(atual);
    }
  }

  function escolherDor(nivel: number) {
    fecharInterativos();
    adicionar({
      autor: 'paciente',
      texto: `Nível ${nivel} de 5 — ${NIVEIS_DOR[nivel - 1].rotulo}`,
    });
    const atual = {
      ...triagem,
      intensidade: nivel,
      faixa: triagem.faixa || faixaDoCadastro || '',
    };
    setTriagem(atual);
    perguntarFaixaOuObservacoes(atual);
  }

  // Texto digitado: depende da etapa da conversa
  function enviarTexto() {
    const conteudo = texto.trim();
    if (!conteudo || digitando || etapa === 'analisando') return;
    setTexto('');

    if (etapa === 'sintomas') return confirmarSintomas([conteudo]);
    if (etapa === 'localizacao') return escolherOpcao('localizacao', conteudo);
    if (etapa === 'duracao') return escolherOpcao('duracao', conteudo);
    if (etapa === 'faixa') return escolherOpcao('faixa', conteudo);
    if (etapa === 'dor') {
      const nivel = Number(conteudo.match(/[1-5]/)?.[0]);
      if (nivel) return escolherDor(nivel);
    }
    if (etapa === 'observacoes') {
      fecharInterativos();
      adicionar({ autor: 'paciente', texto: conteudo });
      return concluirTriagem(triagem, conteudo);
    }
    if (etapa === 'especialidade') {
      const alvo = semAcento(conteudo);
      const encontrada = especialidades.find((e) => semAcento(e.nome).includes(alvo) || alvo.includes(semAcento(e.nome)));
      if (encontrada) return escolherEspecialidade(encontrada.nome);
    }

    fecharInterativos();
    setEtapa('livre');
    const anteriores = mensagensAtuais.current;
    adicionar({ autor: 'paciente', texto: conteudo });
    perguntarIA(conteudo, anteriores);
  }

  // ---------- Microfone ----------

  const gravador = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [audio, setAudio] = useState<'parado' | 'gravando' | 'transcrevendo'>('parado');
  const [segundos, setSegundos] = useState(0);
  const [erroAudio, setErroAudio] = useState('');
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (relogio.current) clearInterval(relogio.current);
    },
    [],
  );

  async function alternarMicrofone() {
    setErroAudio('');
    if (audio === 'transcrevendo') return;
    if (audio === 'parado') {
      try {
        const permissao = await requestRecordingPermissionsAsync();
        if (!permissao.granted) {
          setErroAudio('Permita o uso do microfone nas configurações do celular.');
          return;
        }
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await gravador.prepareToRecordAsync();
        gravador.record();
        setSegundos(0);
        relogio.current = setInterval(() => setSegundos((n) => n + 1), 1000);
        setAudio('gravando');
      } catch {
        setErroAudio('Não foi possível acessar o microfone.');
      }
      return;
    }
    if (relogio.current) clearInterval(relogio.current);
    setAudio('transcrevendo');
    try {
      await gravador.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (!gravador.uri) throw new Error('Não foi possível salvar a gravação.');
      const transcrito = await transcreverAudio(gravador.uri, token);
      setTexto((atual) => (atual ? `${atual} ${transcrito}` : transcrito));
    } catch (e) {
      setErroAudio(e instanceof Error ? e.message : 'Não foi possível transcrever o áudio.');
    } finally {
      setAudio('parado');
    }
  }

  // ---------- Desenho ----------

  function renderCartao(m: Mensagem, cartao: Cartao) {
    const desativado = Boolean(m.respondida);
    switch (cartao.tipo) {
      case 'especialidades':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>ESPECIALIDADES</Text>
            {especialidades.length === 0 ? <Text style={tema.t(13, '400', tema.cores.textoSuave)}>Carregando especialidades...</Text> : null}
            <View style={s.grade}>
              {especialidades.map((e) => (
                <Pressable
                  key={e.nome}
                  disabled={desativado}
                  onPress={() => escolherEspecialidade(e.nome)}
                  accessibilityRole="button"
                  accessibilityLabel={`Agendar ${e.nome}`}
                  style={({ pressed }) => [s.ladrilho, desativado && s.desativado, pressed && { opacity: 0.8 }]}
                >
                  <Text style={tema.t(18)}>{e.icone || iconeDaEspecialidade(e.nome)}</Text>
                  <Text style={[tema.t(13, '700', TEXTO), { flex: 1 }]}>{e.nome}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              disabled={desativado}
              onPress={() => {
                fecharInterativos();
                adicionar({ autor: 'paciente', texto: 'Ainda não sei' });
                comecarTriagem();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [s.naoSei, desativado && s.desativado, pressed && { opacity: 0.8 }]}
            >
              <Text style={tema.t(13, '700', AZUL_TEXTO)}>? Ainda não sei</Text>
            </Pressable>
          </View>
        );

      case 'sintomas':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>SINTOMAS</Text>
            <View style={s.grade}>
              {SINTOMAS.map(([icone, nome]) => {
                const marcado = sintomasMarcados.includes(nome);
                return (
                  <Pressable
                    key={nome}
                    disabled={desativado}
                    onPress={() => setSintomasMarcados((l) => (l.includes(nome) ? l.filter((x) => x !== nome) : [...l, nome]))}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked: marcado,
                      disabled: desativado,
                    }}
                    accessibilityLabel={nome}
                    style={[s.ladrilho, marcado && s.ladrilhoAtivo, desativado && s.desativado]}
                  >
                    <Text style={tema.t(18)}>{icone}</Text>
                    <Text style={[tema.t(13, marcado ? '700' : '600', TEXTO), { flex: 1 }]}>{nome}</Text>
                    {marcado ? <Text style={tema.t(12, '700', AZUL_TEXTO)}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            {!desativado ? (
              <Pressable
                disabled={sintomasMarcados.length === 0}
                onPress={() => confirmarSintomas()}
                accessibilityRole="button"
                accessibilityState={{ disabled: sintomasMarcados.length === 0 }}
                style={[s.confirmar, sintomasMarcados.length === 0 && { opacity: 0.45 }]}
              >
                <Text style={tema.t(14, '700', '#ffffff')}>
                  {sintomasMarcados.length === 0 ? 'Marque ao menos um sintoma' : `Confirmar (${sintomasMarcados.length})`}
                </Text>
              </Pressable>
            ) : null}
          </View>
        );

      case 'escolha':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>{cartao.titulo.toUpperCase()}</Text>
            <View style={{ gap: 8 }}>
              {cartao.opcoes.map(([icone, nome]) => (
                <Pressable
                  key={nome}
                  disabled={desativado}
                  onPress={() => escolherOpcao(cartao.campo, nome)}
                  accessibilityRole="button"
                  accessibilityLabel={nome}
                  style={({ pressed }) => [s.linhaOpcao, desativado && s.desativado, pressed && { opacity: 0.8 }]}
                >
                  <Text style={tema.t(16)}>{icone}</Text>
                  <Text style={[tema.t(14, '600', TEXTO), { flex: 1 }]}>{nome}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        );

      case 'dor':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>NÍVEL DE DOR</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {NIVEIS_DOR.map((n, i) => (
                <Pressable
                  key={n.rotulo}
                  disabled={desativado}
                  onPress={() => escolherDor(i + 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Nível ${i + 1} de 5, ${n.rotulo}`}
                  style={({ pressed }) => [s.nivel, { backgroundColor: n.fundo }, desativado && s.desativado, pressed && { transform: [{ scale: 0.96 }] }]}
                >
                  <Text style={tema.t(20)}>{n.emoji}</Text>
                  <Text style={tema.t(15, '800', n.cor)}>{i + 1}</Text>
                </Pressable>
              ))}
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                marginTop: 8,
              }}
            >
              <Text style={tema.t(11, '600', '#166534')}>1 · Muito leve</Text>
              <Text style={tema.t(11, '600', '#9f1239')}>5 · Muito intensa</Text>
            </View>
          </View>
        );

      case 'resultado': {
        const { resultado, alerta } = cartao;
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>ORIENTAÇÃO DA PRÉ-TRIAGEM</Text>
            {alerta ? (
              <View style={s.emergencia} accessibilityRole="alert">
                <Text style={tema.t(13, '700', '#9f1239', 1.5)}>
                  ⚠️ Dor muito intensa no peito ou falta de ar podem ser sinais de emergência. Se for o caso, ligue agora para o SAMU (192).
                </Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={s.iconeEsp}>
                <Text style={tema.t(24)}>{iconeDaEspecialidade(resultado.especialidade)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={tema.t(12, '500', tema.cores.textoSuave)}>Especialidade sugerida</Text>
                <Text style={tema.t(18, '700', TITULO)}>{resultado.especialidade || 'Clínica Geral'}</Text>
              </View>
            </View>
            {resultado.confianca != null ? (
              <View style={{ marginTop: 12 }} accessible accessibilityLabel={`Confiança da sugestão: ${resultado.confianca}%`}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={tema.t(12, '500', tema.cores.textoSuave)}>Confiança da sugestão</Text>
                  <Text style={tema.t(12, '700', AZUL_TEXTO)}>{Math.round(resultado.confianca)}%</Text>
                </View>
                <View style={s.barra}>
                  <View
                    style={{
                      width: `${Math.max(0, Math.min(100, resultado.confianca))}%`,
                      height: '100%',
                      borderRadius: 4,
                      backgroundColor: AZUL,
                    }}
                  />
                </View>
              </View>
            ) : null}
            {resultado.justificativa ? <Text style={[tema.t(14, '400', TEXTO, 1.55), { marginTop: 12 }]}>{resultado.justificativa}</Text> : null}
            <Text style={[tema.t(11, '400', tema.cores.textoSuave, 1.5), { marginTop: 10 }]}>
              Esta orientação não é um diagnóstico e não substitui a avaliação de um profissional de saúde.
            </Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/paciente/novo-agendamento',
                  params: {
                    especialidade: resultado.especialidade,
                    ...(resultado.idTriagem != null ? { triagem: String(resultado.idTriagem) } : {}),
                  },
                })
              }
              accessibilityRole="button"
              style={({ pressed }) => [s.confirmar, { marginTop: 14 }, pressed && { opacity: 0.85 }]}
            >
              <Text style={tema.t(14, '700', '#ffffff')}>Agendar {resultado.especialidade || 'consulta'}</Text>
            </Pressable>
            <Pressable
              onPress={() => Linking.openURL('tel:192').catch(() => undefined)}
              accessibilityRole="button"
              accessibilityLabel="Emergência: ligar para o SAMU, 192"
              style={({ pressed }) => [s.botaoSamu, pressed && { opacity: 0.8 }]}
            >
              <Text style={tema.t(13, '700', '#be123c')}>📞 Emergência? Ligar 192 (SAMU)</Text>
            </Pressable>
          </View>
        );
      }

      case 'sugestao':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>SUGESTÃO DO ASSISTENTE</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={s.iconeEsp}>
                <Text style={tema.t(22)}>{iconeDaEspecialidade(cartao.especialidade)}</Text>
              </View>
              <Text style={[tema.t(16, '700', TITULO), { flex: 1 }]}>{cartao.especialidade}</Text>
            </View>
            {cartao.justificativa ? <Text style={[tema.t(13, '400', tema.cores.textoSuave, 1.5), { marginTop: 8 }]}>{cartao.justificativa}</Text> : null}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/paciente/novo-agendamento',
                  params: { especialidade: cartao.especialidade },
                })
              }
              accessibilityRole="button"
              style={({ pressed }) => [s.confirmar, { marginTop: 12 }, pressed && { opacity: 0.85 }]}
            >
              <Text style={tema.t(14, '700', '#ffffff')}>Agendar {cartao.especialidade}</Text>
            </Pressable>
          </View>
        );

      case 'agendar':
        return (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/paciente/novo-agendamento',
                params: { especialidade: cartao.especialidade },
              })
            }
            accessibilityRole="button"
            style={({ pressed }) => [s.confirmar, { alignSelf: 'flex-start', paddingHorizontal: 18 }, pressed && { opacity: 0.85 }]}
          >
            <Text style={tema.t(14, '700', '#ffffff')}>Escolher clínica e horário →</Text>
          </Pressable>
        );

      case 'consultas':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>PRÓXIMAS CONSULTAS</Text>
            <View style={{ gap: 8 }}>
              {consultasAgendadas.slice(0, 3).map((c) => (
                <Pressable
                  key={String(c.id)}
                  onPress={() => abrirConsulta(c)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.especialidade} com ${c.nome}, ${c.data} às ${c.hora}. Abrir detalhes`}
                  style={({ pressed }) => [s.linhaOpcao, pressed && { opacity: 0.8 }]}
                >
                  <Text style={tema.t(18)}>{c.icone}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={tema.t(14, '700', TEXTO)}>{c.especialidade}</Text>
                    <Text style={tema.t(12, '400', tema.cores.textoSuave)}>
                      {c.nome} · {c.data} às {c.hora}
                    </Text>
                  </View>
                  <Seta direcao="direita" cor={tema.cores.textoClaro} tamanho={7} />
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => router.push('/paciente/agendamentos')} accessibilityRole="button" style={s.naoSei}>
              <Text style={tema.t(13, '700', AZUL_TEXTO)}>Ver todas as consultas</Text>
            </Pressable>
          </View>
        );

      case 'clinicas':
        return (
          <View style={s.cartao}>
            <Text style={s.rotuloCartao}>CLÍNICAS</Text>
            <View style={{ gap: 8 }}>
              {(catalogo?.clinicas ?? []).slice(0, 6).map((c) => (
                <View key={String(c.id)} style={s.linhaOpcao} accessible accessibilityLabel={`${c.nome}. ${c.endereco}. ${c.telefone}`}>
                  <Text style={tema.t(18)}>🏥</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={tema.t(14, '700', TEXTO)}>{c.nome}</Text>
                    {c.endereco ? <Text style={tema.t(12, '400', tema.cores.textoSuave)}>📍 {c.endereco}</Text> : null}
                    {c.telefone ? <Text style={tema.t(12, '400', tema.cores.textoSuave)}>📞 {c.telefone}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        );

      case 'tentar':
        return (
          <Pressable
            disabled={desativado || digitando}
            onPress={() => {
              fecharInterativos();
              // histórico sem a pergunta que falhou (ela vai de novo como "mensagem")
              const indice = mensagens.findIndex((x) => x.id === m.id);
              perguntarIA(cartao.texto, mensagens.slice(0, Math.max(0, indice - 1)));
            }}
            accessibilityRole="button"
            style={[s.chip, desativado && s.desativado]}
          >
            <Text style={tema.t(13, '700', AZUL_TEXTO)}>↻ Tentar novamente</Text>
          </Pressable>
        );
    }
  }

  const bloqueado = digitando || etapa === 'analisando' || audio !== 'parado';
  const podeEnviar = texto.trim().length > 0 && !bloqueado;
  const placeholder =
    etapa === 'sintomas'
      ? 'Ou descreva o que está sentindo'
      : etapa === 'observacoes'
        ? 'Conte mais detalhes (opcional)'
        : etapa === 'especialidade'
          ? 'Digite o nome da especialidade'
          : 'Digite como podemos ajudar';

  return (
    <Tela fundo="#effbfc" fundoTopo="#ffffff">
      <View style={s.cabecalho}>
        <Pressable onPress={sair} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={6} style={s.botaoRedondo}>
          <Seta cor={TITULO} tamanho={9} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={tema.t(17, '700', TITULO)} accessibilityRole="header" numberOfLines={1}>
            Assistente Consulta Fácil
          </Text>
          <Text style={tema.t(12, '500', tema.alto ? tema.cores.primaria : AZUL_TEXTO)} numberOfLines={1}>
            Assistente virtual · tarefas no chat
          </Text>
        </View>
        <Pressable onPress={() => iniciar(false)} accessibilityRole="button" accessibilityLabel="Reiniciar conversa" hitSlop={6} style={s.botaoRedondo}>
          <Text style={tema.t(18, '400', TITULO)}>↻</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView ref={rolagem} contentContainerStyle={s.conversa} keyboardShouldPersistTaps="handled">
          {mensagens.map((m) =>
            m.autor === 'paciente' ? (
              <View key={m.id} style={{ alignItems: 'flex-end', marginBottom: 14 }}>
                <View style={s.balaoPaciente}>
                  <Text style={tema.t(15, '500', '#ffffff', 1.5)}>{m.texto}</Text>
                </View>
                <Text style={s.hora}>{horaTexto(m.hora)}</Text>
              </View>
            ) : (
              <View key={m.id} style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <View style={[s.avatar, !m.texto && { opacity: 0 }]} importantForAccessibility="no-hide-descendants">
                  <Text style={tema.t(14, '800', '#ffffff')}>✚</Text>
                </View>
                <View style={{ flex: 1, gap: 8, alignItems: 'flex-start' }}>
                  {m.texto ? (
                    <View>
                      <View style={s.balaoAssistente} accessibilityLabel={`Assistente: ${m.texto}`}>
                        <Text style={tema.t(15, '400', TEXTO, 1.6)}>{m.texto}</Text>
                      </View>
                      <Text style={[s.hora, { textAlign: 'left' }]}>{horaTexto(m.hora)}</Text>
                    </View>
                  ) : null}
                  {m.cartao ? <View style={{ alignSelf: 'stretch' }}>{renderCartao(m, m.cartao)}</View> : null}
                  {m.opcoes && !m.respondida
                    ? m.opcoes.map((op) => (
                        <Pressable
                          key={op}
                          onPress={() => atalho(op)}
                          disabled={bloqueado}
                          accessibilityRole="button"
                          style={({ pressed }) => [s.chip, pressed && { opacity: 0.8 }]}
                        >
                          <Text style={tema.t(13, '700', tema.alto ? tema.cores.primaria : AZUL_TEXTO)}>{op}</Text>
                        </Pressable>
                      ))
                    : null}
                </View>
              </View>
            ),
          )}
          {digitando ? (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }} accessibilityLiveRegion="polite" accessibilityLabel="O assistente está digitando">
              <View style={s.avatar}>
                <Text style={tema.t(14, '800', '#ffffff')}>✚</Text>
              </View>
              <View style={[s.balaoAssistente, { paddingVertical: 12 }]}>
                <Text style={tema.t(15, '700', tema.cores.textoClaro)}>{etapa === 'analisando' ? 'Analisando suas respostas…' : '• • •'}</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View style={s.rodape}>
          <Text style={s.aviso}>Respostas geradas por inteligência artificial. A orientação não substitui avaliação profissional.</Text>
          {erroAudio ? (
            <Text style={[tema.t(12, '500', '#dc2626'), { textAlign: 'center', marginBottom: 6 }]} accessibilityRole="alert">
              {erroAudio}
            </Text>
          ) : null}
          {audio !== 'parado' ? (
            <Text
              style={[tema.t(12, '600', audio === 'gravando' ? '#dc2626' : AZUL_TEXTO), { textAlign: 'center', marginBottom: 6 }]}
              accessibilityLiveRegion="polite"
            >
              {audio === 'gravando' ? `● Gravando 00:${String(segundos).padStart(2, '0')} — toque no microfone para terminar` : 'Transcrevendo seu áudio...'}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <Pressable
              onPress={alternarMicrofone}
              disabled={audio === 'transcrevendo' || digitando}
              accessibilityRole="button"
              accessibilityLabel={audio === 'gravando' ? 'Parar gravação e transcrever' : 'Falar por áudio'}
              style={[
                s.botaoMic,
                audio === 'gravando' && {
                  backgroundColor: '#ef4444',
                  borderColor: '#ef4444',
                },
              ]}
            >
              <Text style={tema.t(18, '400', audio === 'gravando' ? '#ffffff' : AZUL_TEXTO)}>{audio === 'gravando' ? '■' : '🎙️'}</Text>
            </Pressable>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              placeholder={placeholder}
              placeholderTextColor={tema.cores.placeholder}
              multiline
              maxLength={500}
              editable={audio === 'parado'}
              accessibilityLabel="Mensagem para o assistente"
              style={s.entrada}
            />
            <Pressable
              onPress={enviarTexto}
              disabled={!podeEnviar}
              accessibilityRole="button"
              accessibilityLabel="Enviar mensagem"
              accessibilityState={{ disabled: !podeEnviar }}
              style={[
                s.botaoEnviar,
                podeEnviar && {
                  backgroundColor: tema.alto ? tema.cores.primaria : AZUL,
                },
              ]}
            >
              <Text style={[tema.t(17, '700', podeEnviar ? '#ffffff' : '#94a3b8'), { transform: [{ rotate: '-45deg' }] }]}>➤</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#eef3f7',
  },
  botaoRedondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f0f4f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  conversa: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 12 },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: tema.alto ? tema.cores.primaria : AZUL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balaoAssistente: {
    maxWidth: '100%',
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    backgroundColor: '#ffffff',
    borderWidth: tema.alto ? 1 : 0,
    borderColor: tema.cores.borda,
    ...sombra(0.07, 10, 3),
  },
  balaoPaciente: {
    maxWidth: '82%',
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    backgroundColor: tema.alto ? tema.cores.primaria : AZUL,
  },
  hora: {
    ...tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#94a6b8'),
    marginTop: 4,
    textAlign: 'right',
  },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.primaria : BORDA_CHIP,
    backgroundColor: '#ffffff',
  },
  cartao: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: tema.alto ? 1 : 0,
    borderColor: tema.cores.borda,
    ...sombra(0.07, 10, 3),
  },
  rotuloCartao: {
    ...tema.t(11, '700', tema.alto ? tema.cores.textoSuave : '#8a9bb0'),
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ladrilho: {
    width: '48.5%',
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#edf0f5',
    backgroundColor: '#f8fafc',
  },
  ladrilhoAtivo: {
    borderColor: AZUL,
    borderWidth: 2,
    backgroundColor: '#e7fbff',
  },
  naoSei: {
    marginTop: 10,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.primaria : BORDA_CHIP,
    backgroundColor: '#ecfdff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaOpcao: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#edf0f5',
    backgroundColor: '#f8fafc',
  },
  nivel: {
    flex: 1,
    minHeight: 64,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  desativado: { opacity: 0.5 },
  confirmar: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: tema.alto ? tema.cores.primaria : AZUL,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  iconeEsp: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#e4faff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barra: {
    height: 7,
    marginTop: 6,
    borderRadius: 4,
    backgroundColor: '#e0eaf1',
    overflow: 'hidden',
  },
  emergencia: {
    padding: 12,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  botaoSamu: {
    marginTop: 8,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecdd3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodape: {
    paddingTop: 10,
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#eef3f7',
  },
  aviso: {
    ...tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#8a9bb0', 1.5),
    textAlign: 'center',
    marginBottom: 10,
  },
  botaoMic: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.primaria : BORDA_CHIP,
    backgroundColor: '#ecfdff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entrada: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e2eaf1',
    backgroundColor: '#f8fafc',
    ...tema.t(15, '400', TEXTO),
  },
  botaoEnviar: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
