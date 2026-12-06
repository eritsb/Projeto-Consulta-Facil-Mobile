// Perfil do paciente (dados, senha, acessibilidade, lembrete, ajuda, sair) e página de notificações.

import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CampoData, CampoTexto, Interruptor, Seletor, type AparenciaCampo } from '../../componentes/campos';
import { Folha } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_PACIENTE, Tela } from '../../componentes/navegacao';
import { Contador, ListaNotificacoes } from '../../componentes/notificacoes';
import { useAuth } from '../../contexto/AuthContext';
import { usePaciente } from '../../contexto/PacienteContext';
import { chaveLidasPaciente, lerNotificacoesLidas, salvarNotificacoesLidas } from '../../servicos/armazenamento';
import { dataBrParaISO, emailValido, formatarTelefone, isoParaDataBr, telefoneValido } from '../../servicos/formatos';
import { gerarNotificacoesPaciente } from '../../servicos/notificacoes';
import { alterarSenha, salvarPaciente } from '../../servicos/paciente';
import { estilos, sombra, useEstilos, usePreferencias, useTema } from '../../tema/TemaContext';

const ITENS_PERFIL = [
  { id: 'dados', icone: '✏️', titulo: 'Editar dados pessoais' },
  { id: 'privacidade', icone: '🔒', titulo: 'Privacidade e segurança' },
  { id: 'acessibilidade', icone: '♿', titulo: 'Acessibilidade' },
  { id: 'notificacoes', icone: '🔔', titulo: 'Notificações' },
  { id: 'configuracoes', icone: '⚙️', titulo: 'Configurações' },
  { id: 'ajuda', icone: '❓', titulo: 'Ajuda e instruções' },
] as const;

type Painel = (typeof ITENS_PERFIL)[number]['id'] | 'sair';

const INSTRUCOES = [
  {
    titulo: 'Agendar uma consulta',
    passos: [
      'Na tela Início, toque em "Já sei o que preciso" para escolher a especialidade, ou em "Preciso de atendimento" para responder à pré-triagem.',
      'Escolha a clínica e o profissional.',
      'Escolha uma data e um horário livres.',
      'Revise os dados e confirme o agendamento.',
    ],
  },
  {
    titulo: 'Ver, reagendar ou cancelar um agendamento',
    passos: [
      'Abra Agendamentos no menu inferior.',
      'Toque na consulta que deseja consultar.',
      'Confira os detalhes ou use as opções Reagendar e Cancelar agendamento.',
    ],
  },
  {
    titulo: 'Usar a pré-triagem por áudio',
    passos: [
      'Na pré-triagem, escolha Falar sobre o que estou sentindo.',
      'Toque no microfone e fale perto do aparelho.',
      'Escreva um resumo do relato para continuar.',
    ],
  },
];

const APARENCIA: AparenciaCampo = { altura: 44, raio: 9, tamanhoRotulo: 12, pesoRotulo: '600', corRotulo: '#263b59' };

// Notificações do paciente com "lida" guardado no aparelho
function useNotificacoesPaciente() {
  const { consultas, paciente, usuario } = usePaciente();
  const { preferencias } = usePreferencias();
  const idPaciente = paciente?.id ?? usuario.idPaciente;
  const [lidas, setLidas] = useState<Set<string>>(new Set());

  useEffect(() => {
    let ativo = true;
    if (idPaciente == null) return;
    lerNotificacoesLidas(chaveLidasPaciente(idPaciente)).then((ids) => ativo && setLidas(ids));
    return () => {
      ativo = false;
    };
  }, [idPaciente]);

  const notificacoes = useMemo(
    () => gerarNotificacoesPaciente(consultas, preferencias.lembreteDias).map((n) => ({ ...n, lida: lidas.has(n.id) })),
    [consultas, preferencias.lembreteDias, lidas],
  );

  const marcarComoLidas = useCallback(
    (ids: string[]) => {
      setLidas((atuais) => {
        const novas = new Set([...atuais, ...ids]);
        if (idPaciente != null) salvarNotificacoesLidas(chaveLidasPaciente(idPaciente), novas);
        return novas;
      });
    },
    [idPaciente],
  );

  return { notificacoes, naoLidas: notificacoes.filter((n) => !n.lida).length, marcarComoLidas };
}

// ---------- Notificações ----------

export function NotificacoesPacienteTela() {
  const tema = useTema();
  const { notificacoes, marcarComoLidas } = useNotificacoesPaciente();
  const { estado } = usePaciente();

  return (
    <Tela fundo="#effbfc" fundoTopo="#ffffff">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: '#ffffff' }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/paciente/inicio'))}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#eff3f7', alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={[tema.t(28, '700', '#29384e'), { marginTop: -4 }]}>‹</Text>
        </Pressable>
        <Text style={[tema.t(20, '700', '#14233d'), { flex: 1, textAlign: 'center', marginRight: 60 }]} accessibilityRole="header">
          Notificações
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32 }}>
        {estado === 'carregando' ? <Text style={tema.t(14, '400', tema.cores.textoSuave)}>Carregando notificações...</Text> : null}
        {estado !== 'carregando' ? (
          <ListaNotificacoes
            notificacoes={notificacoes}
            aoLer={(id) => marcarComoLidas([id])}
            aoLerTodas={() => marcarComoLidas(notificacoes.map((n) => n.id))}
            mostrarLerTodasNaSecao
            vazio={
              <View style={{ paddingVertical: 65, paddingHorizontal: 12, alignItems: 'center', gap: 8 }}>
                <Text style={tema.t(32)}>🔔</Text>
                <Text style={tema.t(16, '700', '#14233d')}>Nenhuma notificação no momento</Text>
                <Text style={[tema.t(13, '400', tema.alto ? tema.cores.textoSuave : '#8292a8', 1.5), { textAlign: 'center' }]}>
                  Avisos sobre suas consultas, como confirmações, cancelamentos e lembretes, aparecerão aqui.
                </Text>
              </View>
            }
          />
        ) : null}
      </ScrollView>
    </Tela>
  );
}

// ---------- Perfil ----------

export function PerfilPacienteTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { sair } = useAuth();
  const { usuario, paciente, setPaciente } = usePaciente();
  const { preferencias, alterarPreferencias } = usePreferencias();
  const { naoLidas } = useNotificacoesPaciente();

  const [painel, setPainel] = useState<Painel | null>(null);
  const [mensagem, setMensagem] = useState('');

  const dadosDoUsuario = useCallback(
    () => ({
      nome: (usuario?.nome ?? usuario?.name ?? usuario?.nomeCompleto ?? '') as string,
      email: (usuario?.email ?? '') as string,
      telefone: formatarTelefone(usuario?.telefone ?? ''),
      dataNascimento: isoParaDataBr(usuario?.dataNascimento ?? ''),
    }),
    [usuario],
  );
  const [dados, setDados] = useState(dadosDoUsuario);
  const [errosDados, setErrosDados] = useState<Record<string, string>>({});
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [erroDados, setErroDados] = useState('');

  const [senhas, setSenhas] = useState({ atual: '', nova: '', confirmar: '' });
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const [erroSenha, setErroSenha] = useState('');
  const [salvandoSenha, setSalvandoSenha] = useState(false);

  const atuais = dadosDoUsuario();
  const iniciais = (atuais.nome || 'Paciente')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  function abrirPainel(id: Painel) {
    setMensagem('');
    setErrosDados({});
    setErroDados('');
    setErroSenha('');
    if (id === 'notificacoes') {
      router.push('/paciente/notificacoes');
      return;
    }
    if (id === 'dados') setDados(dadosDoUsuario());
    setPainel(id);
  }

  function fecharPainel() {
    setPainel(null);
    setSenhas({ atual: '', nova: '', confirmar: '' });
    setMostrarSenhas(false);
  }

  async function salvarDados() {
    const erros: Record<string, string> = {};
    if (dados.nome.trim().length < 3) erros.nome = 'Informe seu nome completo.';
    if (!emailValido(dados.email)) erros.email = 'Informe um e-mail válido.';
    if (dados.telefone.trim() && !telefoneValido(dados.telefone)) {
      erros.telefone = 'Informe o telefone com DDD, por exemplo (81) 99999-0000.';
    }
    const nascimentoISO = dados.dataNascimento ? dataBrParaISO(dados.dataNascimento) : '';
    if (dados.dataNascimento && !nascimentoISO) erros.dataNascimento = 'Informe a data no formato DD/MM/AAAA.';
    else if (nascimentoISO && nascimentoISO > new Date().toISOString().slice(0, 10)) {
      erros.dataNascimento = 'A data de nascimento não pode estar no futuro.';
    }
    setErrosDados(erros);
    if (Object.keys(erros).length > 0) return;
    if (!paciente) {
      setErroDados('Seu cadastro ainda não foi carregado. Tente de novo em instantes.');
      return;
    }

    const novos = { nome: dados.nome.trim(), email: dados.email.trim(), telefone: dados.telefone.trim(), dataNascimento: nascimentoISO };
    setSalvandoDados(true);
    setErroDados('');
    try {
      await salvarPaciente(paciente, novos, usuario.token);
      setPaciente({ ...paciente, ...novos, cadastro: { ...paciente.cadastro, nome: novos.nome, email: novos.email, telefone: novos.telefone } });
      fecharPainel();
      setMensagem('Dados atualizados com sucesso.');
    } catch (e) {
      setErroDados(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvandoDados(false);
    }
  }

  async function trocarSenha() {
    setErroSenha('');
    if (!senhas.atual) return setErroSenha('Informe a senha atual.');
    if (senhas.nova.length < 8) return setErroSenha('A nova senha precisa ter pelo menos 8 caracteres.');
    if (senhas.nova === senhas.atual) return setErroSenha('A nova senha precisa ser diferente da atual.');
    if (senhas.nova !== senhas.confirmar) return setErroSenha('A confirmação não é igual à nova senha.');
    if (!paciente) return setErroSenha('Seu cadastro ainda não foi carregado. Tente de novo em instantes.');
    setSalvandoSenha(true);
    try {
      await alterarSenha(paciente, senhas.atual, senhas.nova, usuario.token);
      fecharPainel();
      setMensagem('Senha alterada com sucesso.');
    } catch (e) {
      setErroSenha(e instanceof Error ? e.message : 'Não foi possível alterar a senha.');
    } finally {
      setSalvandoSenha(false);
    }
  }

  async function alterarPreferencia<K extends keyof typeof preferencias>(campo: K, valor: (typeof preferencias)[K]) {
    const guardou = await alterarPreferencias({ ...preferencias, [campo]: valor });
    setMensagem(guardou ? '' : 'Não foi possível guardar a preferência neste aparelho. Ela vale só enquanto o app estiver aberto.');
  }

  const tituloPainel = painel === 'sair' ? 'Sair da conta?' : ITENS_PERFIL.find((i) => i.id === painel)?.titulo;

  return (
    <Tela fundo="#effbfc">
      <ScrollView contentContainerStyle={{ paddingTop: 24, paddingHorizontal: 20, paddingBottom: 32 }}>
        <Text style={[tema.t(22, '700', '#14233d'), { marginBottom: 22 }]} accessibilityRole="header">
          Perfil
        </Text>

        <View style={s.identidade}>
          <View style={s.avatar}>
            <Text style={tema.t(19, '700', '#ffffff')}>{iniciais}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={tema.t(14, '700', '#15233b')}>{atuais.nome || 'Paciente'}</Text>
            <Text style={s.identidadeTexto}>{atuais.email || 'E-mail não informado'}</Text>
            <Text style={s.identidadeTexto}>{atuais.telefone || 'Telefone não informado'}</Text>
          </View>
        </View>

        <View style={s.opcoes}>
          {ITENS_PERFIL.map((item, i) => (
            <Pressable
              key={item.id}
              onPress={() => abrirPainel(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.id === 'notificacoes' && naoLidas > 0 ? `${item.titulo}, ${naoLidas} não lidas` : item.titulo}
              style={({ pressed }) => [s.opcao, i === ITENS_PERFIL.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}
            >
              <Text style={[tema.t(16), { width: 24, textAlign: 'center' }]}>{item.icone}</Text>
              <Text style={[tema.t(13, '500', '#22324c'), { flex: 1 }]}>{item.titulo}</Text>
              {item.id === 'notificacoes' && naoLidas > 0 ? <Contador valor={naoLidas} /> : null}
              <Text style={tema.t(23, '400', tema.cores.textoClaro)}>›</Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={() => abrirPainel('sair')} accessibilityRole="button" style={({ pressed }) => [s.sair, pressed && { opacity: 0.6 }]}>
          <Text style={tema.t(13, '600', tema.alto ? '#b91c1c' : '#ff3445')}>Sair da conta</Text>
        </Pressable>

        {mensagem ? (
          <Text style={[tema.t(12, '500', tema.alto ? '#055b6b' : '#078ba4'), { marginTop: 12, textAlign: 'center' }]} accessibilityLiveRegion="polite">
            {mensagem}
          </Text>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PACIENTE} itemAtivo="perfil" />

      <Folha aberta={painel !== null} aoFechar={fecharPainel} titulo={tituloPainel} bloqueada={salvandoDados || salvandoSenha}>
        {painel === 'dados' ? (
          <View style={s.formulario}>
            <CampoTexto rotulo="Nome completo" valor={dados.nome} aoMudar={(v) => setDados((d) => ({ ...d, nome: v }))} autoCompletar="name" maiusculas="words" erro={errosDados.nome} aparencia={APARENCIA} />
            <CampoTexto rotulo="E-mail" teclado="email-address" valor={dados.email} aoMudar={(v) => setDados((d) => ({ ...d, email: v }))} autoCompletar="email" erro={errosDados.email} aparencia={APARENCIA} />
            <CampoTexto
              rotulo="Telefone"
              teclado="phone-pad"
              placeholder="(81) 99999-0000"
              valor={dados.telefone}
              aoMudar={(v) => setDados((d) => ({ ...d, telefone: formatarTelefone(v) }))}
              autoCompletar="tel"
              erro={errosDados.telefone}
              aparencia={APARENCIA}
            />
            <CampoData
              rotulo="Data de nascimento"
              valor={dados.dataNascimento}
              aoMudar={(v) => setDados((d) => ({ ...d, dataNascimento: v }))}
              erro={errosDados.dataNascimento}
              aparencia={APARENCIA}
            />
            {erroDados ? <TextoErro texto={erroDados} /> : null}
            <BotaoPerfil texto={salvandoDados ? 'Salvando...' : 'Salvar alterações'} aoPressionar={salvarDados} desabilitado={salvandoDados} />
          </View>
        ) : null}

        {painel === 'privacidade' ? (
          <View style={s.formulario}>
            <Text style={s.aviso}>
              Para sua segurança, informe a senha atual antes de escolher uma nova. Nunca compartilhe sua senha com outras pessoas.
            </Text>
            <CampoTexto rotulo="Senha atual" senha={!mostrarSenhas} valor={senhas.atual} aoMudar={(v) => setSenhas((a) => ({ ...a, atual: v }))} autoCompletar="current-password" maiusculas="none" aparencia={APARENCIA} />
            <CampoTexto rotulo="Nova senha" senha={!mostrarSenhas} placeholder="Mínimo 8 caracteres" valor={senhas.nova} aoMudar={(v) => setSenhas((a) => ({ ...a, nova: v }))} autoCompletar="new-password" maiusculas="none" aparencia={APARENCIA} />
            <CampoTexto rotulo="Confirmar nova senha" senha={!mostrarSenhas} valor={senhas.confirmar} aoMudar={(v) => setSenhas((a) => ({ ...a, confirmar: v }))} autoCompletar="new-password" maiusculas="none" aparencia={APARENCIA} />
            <Interruptor titulo="Mostrar senhas" valor={mostrarSenhas} aoMudar={setMostrarSenhas} />
            {erroSenha ? <TextoErro texto={erroSenha} /> : null}
            <BotaoPerfil texto={salvandoSenha ? 'Alterando...' : 'Alterar minha senha'} aoPressionar={trocarSenha} desabilitado={salvandoSenha} />
          </View>
        ) : null}

        {painel === 'acessibilidade' ? (
          <View style={s.formulario}>
            <Interruptor
              titulo="Letras maiores"
              descricao="Aumenta o tamanho do texto em todo o aplicativo."
              valor={preferencias.fonteMaior}
              aoMudar={(v) => alterarPreferencia('fonteMaior', v)}
            />
            <Interruptor
              titulo="Alto contraste"
              descricao="Deixa textos mais escuros e bordas mais visíveis."
              valor={preferencias.altoContraste}
              aoMudar={(v) => alterarPreferencia('altoContraste', v)}
            />
            <Text style={s.aviso}>As mudanças valem na hora e ficam salvas neste aparelho.</Text>
            <BotaoPerfil texto="Concluir" aoPressionar={fecharPainel} />
          </View>
        ) : null}

        {painel === 'configuracoes' ? (
          <View style={s.formulario}>
            <Seletor
              rotulo="Lembrete de consulta"
              valor={String(preferencias.lembreteDias)}
              opcoes={[
                { valor: '1', rotulo: '1 dia antes' },
                { valor: '2', rotulo: '2 dias antes' },
                { valor: '7', rotulo: '7 dias antes' },
              ]}
              aoMudar={(v) => alterarPreferencia('lembreteDias', Number(v))}
              aparencia={APARENCIA}
            />
            <Text style={s.aviso}>
              O lembrete aparece em Notificações quando sua consulta estiver a esse número de dias (ou menos). A escolha fica salva neste
              aparelho.
            </Text>
            <BotaoPerfil texto="Concluir" aoPressionar={fecharPainel} />
          </View>
        ) : null}

        {painel === 'ajuda' ? (
          <View style={{ gap: 12 }}>
            <View style={{ padding: 14, borderRadius: 12, backgroundColor: '#e8fafd' }}>
              <Text style={tema.t(13, '700', tema.alto ? '#055b6b' : '#078ba4')}>Como usar o Consulta Fácil</Text>
              <Text style={[tema.t(12, '400', tema.cores.texto, 1.5), { marginTop: 7 }]}>
                Siga os passos abaixo. As instruções ficam sempre disponíveis nesta tela.
              </Text>
            </View>
            {INSTRUCOES.map((grupo) => (
              <View key={grupo.titulo} style={s.ajudaGrupo}>
                <Text style={[tema.t(13, '700', '#172b45'), { marginBottom: 12 }]}>{grupo.titulo}</Text>
                {grupo.passos.map((passo, i) => (
                  <View key={passo} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: i === grupo.passos.length - 1 ? 0 : 10 }}>
                    <View style={s.passoNumero}>
                      <Text style={tema.t(11, '700', tema.alto ? '#055b6b' : '#009ab7')}>{i + 1}</Text>
                    </View>
                    <Text style={[tema.t(12, '400', tema.alto ? tema.cores.texto : '#526681', 1.5), { flex: 1, marginTop: 2 }]}>{passo}</Text>
                  </View>
                ))}
              </View>
            ))}
            <View style={{ padding: 14, borderWidth: 1, borderColor: '#ffd66b', borderRadius: 12, backgroundColor: '#fffaf0' }}>
              <Text style={tema.t(12, '700', tema.alto ? '#7c4a03' : '#b96a00')}>Dica de segurança</Text>
              <Text style={[tema.t(12, '400', tema.alto ? '#7c4a03' : '#b96a00', 1.5), { marginTop: 7 }]}>
                Nunca compartilhe sua senha. Seus dados são usados somente para organizar e viabilizar seu atendimento.
              </Text>
            </View>
          </View>
        ) : null}

        {painel === 'sair' ? (
          <View style={s.formulario}>
            <Text style={[tema.t(13, '400', tema.cores.textoClaro, 1.6), { textAlign: 'center' }]}>
              Você precisará entrar novamente para acessar seus agendamentos.
            </Text>
            <BotaoPerfil
              texto="Sair"
              perigo
              aoPressionar={async () => {
                fecharPainel();
                await sair();
                router.replace('/login');
              }}
            />
            <BotaoPerfil texto="Cancelar" secundario aoPressionar={fecharPainel} />
          </View>
        ) : null}
      </Folha>
    </Tela>
  );
}

function TextoErro({ texto }: { texto: string }) {
  const tema = useTema();
  return (
    <Text style={tema.t(13, '500', '#b3261e', 1.4)} accessibilityRole="alert">
      {texto}
    </Text>
  );
}

function BotaoPerfil({
  texto,
  aoPressionar,
  desabilitado,
  perigo,
  secundario,
}: {
  texto: string;
  aoPressionar: () => void;
  desabilitado?: boolean;
  perigo?: boolean;
  secundario?: boolean;
}) {
  const tema = useTema();
  const fundo = perigo ? '#ff3045' : secundario ? '#ffffff' : tema.alto ? tema.cores.primaria : '#00b5d1';
  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(desabilitado) }}
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 10,
        backgroundColor: fundo,
        borderWidth: secundario ? 1 : 0,
        borderColor: '#dce5ef',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        opacity: desabilitado ? 0.6 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={tema.t(13, '700', secundario ? '#263b59' : '#ffffff')}>{texto}</Text>
    </Pressable>
  );
}

const criarEstilos = estilos((tema) => ({
  identidade: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e5edf3',
    borderRadius: 14,
    ...sombra(0.06, 8, 2),
  },
  avatar: { width: 52, height: 52, borderRadius: 12, backgroundColor: tema.alto ? tema.cores.primaria : '#00b5d1', alignItems: 'center', justifyContent: 'center' },
  identidadeTexto: tema.t(12, '400', tema.alto ? tema.cores.textoSuave : '#8495ab'),
  opcoes: {
    marginTop: 18,
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e5edf3',
    borderRadius: 14,
    backgroundColor: '#ffffff',
  },
  opcao: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: tema.alto ? tema.cores.borda : '#edf1f5',
  },
  sair: {
    marginTop: 18,
    padding: 13,
    minHeight: 46,
    borderWidth: 1,
    borderColor: tema.alto ? '#b91c1c' : '#ffd4d7',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formulario: { gap: 14 },
  aviso: tema.t(12, '400', tema.cores.textoClaro, 1.5),
  ajudaGrupo: { padding: 14, borderWidth: 1, borderColor: tema.alto ? tema.cores.borda : '#e3eaf1', borderRadius: 12 },
  passoNumero: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#dff7fb', alignItems: 'center', justifyContent: 'center' },
}));
