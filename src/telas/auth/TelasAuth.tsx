// Boas-vindas, login, cadastro e recuperação de senha (mesmo visual da versão web).

import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { Botao, BotaoTexto, BotaoVoltar, Logo } from '../../componentes/basicos';
import { CampoData, CampoTexto } from '../../componentes/campos';
import { Tela } from '../../componentes/navegacao';
import { useAuth } from '../../contexto/AuthContext';
import { pedirRecuperacaoSenha } from '../../servicos/autenticacao';
import { dataBrParaISO, formatarCpf, formatarTelefone } from '../../servicos/formatos';
import { cadastrarPaciente } from '../../servicos/paciente';
import { estilos, useEstilos, useTema } from '../../tema/TemaContext';

const FUNDO = '#f4fbfb';
const TITULO = '#0b1e2d';
const SUAVE = '#64748b';

function voltarOu(rota: '/boas-vindas' | '/login') {
  if (router.canGoBack()) router.back();
  else router.replace(rota);
}

function MolduraAuth({ titulo, aoVoltar, children }: { titulo: string; aoVoltar: () => void; children: ReactNode }) {
  const s = useEstilos(criarEstilos);
  return (
    <Tela fundo={FUNDO}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.pagina} keyboardShouldPersistTaps="handled">
          <View style={s.topo}>
            <BotaoVoltar aoPressionar={aoVoltar} />
            <Text style={s.topoTitulo} accessibilityRole="header">
              {titulo}
            </Text>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Tela>
  );
}

// ---------- Boas-vindas ----------

export function BoasVindasTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  return (
    <Tela fundo={FUNDO}>
      <ScrollView contentContainerStyle={s.boasVindas}>
        <View style={s.boasVindasConteudo}>
          <Logo tamanho={112} estilo={{ marginBottom: 12 }} />
          <Text style={[tema.t(18, '700', tema.cores.primaria), { marginBottom: 28 }]}>Consulta Fácil</Text>
          <Text style={[tema.t(32, '700', TITULO, 1.2), { textAlign: 'center', marginBottom: 16 }]} accessibilityRole="header">
            Cuide do seu próximo passo.
          </Text>
          <Text style={[tema.t(15, '400', SUAVE, 1.5), { textAlign: 'center' }]}>
            Encontre o atendimento que você precisa de forma simples e segura.
          </Text>
        </View>

        <View style={{ gap: 12, marginBottom: 20 }}>
          <Botao texto="Começar" aoPressionar={() => router.push('/cadastro')} />
          <Botao texto="Já tenho uma conta" variante="contorno" raio={12} altura={52} aoPressionar={() => router.push('/login')} />
        </View>
      </ScrollView>
    </Tela>
  );
}

// ---------- Login ----------

export function LoginTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { entrar } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function enviarLogin() {
    if (carregando) return;
    setErro('');
    setCarregando(true);
    try {
      // Ao entrar, o layout leva para a área do perfil (paciente, profissional ou administrador)
      await entrar(email, senha);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao entrar.');
      setCarregando(false);
    }
  }

  return (
    <MolduraAuth titulo="Entrar" aoVoltar={() => voltarOu('/boas-vindas')}>
      <View style={{ marginBottom: 28 }}>
        <Logo tamanho={72} estilo={{ marginBottom: 14 }} />
        <Text style={s.titulo}>Bem-vindo de volta</Text>
        <Text style={s.subtitulo}>Entre com seus dados para continuar</Text>
      </View>

      <View style={{ gap: 16, flex: 1 }}>
        <CampoTexto rotulo="E-mail" teclado="email-address" autoCompletar="email" placeholder="seu@email.com" valor={email} aoMudar={setEmail} />
        <CampoTexto
          rotulo="Senha"
          senha
          autoCompletar="current-password"
          placeholder="Mínimo 8 caracteres"
          valor={senha}
          aoMudar={setSenha}
          aoEnviar={enviarLogin}
        />

        <View style={{ alignSelf: 'flex-start', marginTop: -4, marginBottom: 8 }}>
          <BotaoTexto texto="Esqueci minha senha" aoPressionar={() => router.push('/esqueci-senha')} />
        </View>

        {erro ? (
          <Text style={tema.t(14, '500', '#dc2626')} accessibilityRole="alert">
            {erro}
          </Text>
        ) : null}

        <Botao texto={carregando ? 'Entrando...' : 'Entrar'} aoPressionar={enviarLogin} desabilitado={carregando} estilo={{ marginTop: 8 }} />

        <View style={s.rodapeLink}>
          <Text style={tema.t(14, '400', SUAVE)}>Não tem uma conta?</Text>
          <BotaoTexto texto="Cadastrar" aoPressionar={() => router.replace('/cadastro')} />
        </View>
      </View>
    </MolduraAuth>
  );
}

// ---------- Cadastro do paciente ----------

export function CadastroTela() {
  const s = useEstilos(criarEstilos);
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [endereco, setEndereco] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  async function realizarCadastro() {
    if (enviando) return;
    setErro('');

    if (senha !== confirmarSenha) {
      setErro('As senhas não coincidem.');
      return;
    }
    const nascimentoISO = dataNascimento ? dataBrParaISO(dataNascimento) : '';
    if (dataNascimento && !nascimentoISO) {
      setErro('Informe a data de nascimento no formato DD/MM/AAAA.');
      return;
    }

    setEnviando(true);
    try {
      await cadastrarPaciente({
        nome,
        cpf,
        data_nascimento: nascimentoISO,
        telefone,
        email,
        senha,
        endereco: endereco || 'Recife - PE',
      });
      Alert.alert('Cadastro realizado com sucesso!', 'Agora entre com seu e-mail e senha.', [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao realizar o cadastro. Verifique os dados preenchidos.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <MolduraAuth titulo="Criar conta" aoVoltar={() => voltarOu('/boas-vindas')}>
      <View style={{ marginBottom: 24 }}>
        <Text style={s.titulo}>Bem-vindo!</Text>
        <Text style={s.subtitulo}>Preencha os dados para criar sua conta</Text>
      </View>

      <View style={{ gap: 16, paddingBottom: 24 }}>
        <CampoTexto rotulo="Nome completo" placeholder="Maria Aparecida Silva" autoCompletar="name" maiusculas="words" valor={nome} aoMudar={setNome} />
        <CampoTexto rotulo="CPF" placeholder="000.000.000-00" teclado="number-pad" valor={cpf} aoMudar={(v) => setCpf(formatarCpf(v))} />
        <CampoData rotulo="Data de nascimento" valor={dataNascimento} aoMudar={setDataNascimento} />
        <CampoTexto
          rotulo="Telefone / WhatsApp"
          placeholder="(81) 99999-0000"
          teclado="phone-pad"
          autoCompletar="tel"
          valor={telefone}
          aoMudar={(v) => setTelefone(formatarTelefone(v))}
        />
        <CampoTexto rotulo="E-mail" placeholder="seu@email.com" teclado="email-address" autoCompletar="email" valor={email} aoMudar={setEmail} />
        <CampoTexto rotulo="Endereço" placeholder="Ex: Rua Exemplo, 123 - Recife" autoCompletar="street-address" valor={endereco} aoMudar={setEndereco} />
        <CampoTexto rotulo="Senha" senha autoCompletar="new-password" placeholder="Mínimo 8 caracteres" valor={senha} aoMudar={setSenha} />
        <CampoTexto
          rotulo="Confirmar senha"
          senha
          autoCompletar="new-password"
          placeholder="Repita a senha"
          valor={confirmarSenha}
          aoMudar={setConfirmarSenha}
          aoEnviar={realizarCadastro}
        />

        {erro ? <Text style={s.erro} accessibilityRole="alert">{erro}</Text> : null}

        <Botao texto={enviando ? 'Cadastrando...' : 'Cadastrar'} aoPressionar={realizarCadastro} desabilitado={enviando} />
      </View>
    </MolduraAuth>
  );
}

// ---------- Recuperar acesso ----------

export function EsqueciSenhaTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function realizarEnvio() {
    if (enviando) return;
    setErro('');
    if (!email.trim()) {
      setErro('Informe o e-mail cadastrado.');
      return;
    }
    setEnviando(true);
    try {
      await pedirRecuperacaoSenha(email);
      router.replace({ pathname: '/email-enviado', params: { email: email.trim() } });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar o link agora.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <MolduraAuth titulo="Recuperar acesso" aoVoltar={() => voltarOu('/login')}>
      <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 24 }}>
        <View style={s.circulo}>
          <Text style={tema.t(28)}>🔑</Text>
        </View>
      </View>

      <View style={{ marginBottom: 24 }}>
        <Text style={s.titulo}>Esqueceu sua senha?</Text>
        <Text style={[s.subtitulo, { lineHeight: 14 * 1.5 * tema.escala }]}>
          Informe o e-mail cadastrado e enviaremos um link para criar uma nova senha.
        </Text>
      </View>

      <View style={{ gap: 24, flex: 1 }}>
        <CampoTexto rotulo="E-mail" placeholder="seu@email.com" teclado="email-address" autoCompletar="email" valor={email} aoMudar={setEmail} aoEnviar={realizarEnvio} />

        {erro ? (
          <Text style={tema.t(15, '400', '#b3261e', 1.4)} accessibilityRole="alert">
            {erro}
          </Text>
        ) : null}

        <View style={{ gap: 12, marginTop: 'auto', paddingBottom: 24 }}>
          <Botao texto={enviando ? 'Enviando...' : 'Enviar link de recuperação'} aoPressionar={realizarEnvio} desabilitado={enviando} />
          <Botao texto="Voltar ao login" variante="contorno" raio={12} altura={52} aoPressionar={() => voltarOu('/login')} />
        </View>
      </View>
    </MolduraAuth>
  );
}

export function EmailEnviadoTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { email } = useLocalSearchParams<{ email?: string }>();

  return (
    <MolduraAuth titulo="Recuperar acesso" aoVoltar={() => router.replace('/login')}>
      <View style={{ flex: 1, alignItems: 'center', paddingTop: 40 }}>
        <View style={[s.circulo, { marginBottom: 24 }]}>
          <Text style={tema.t(32, '700', '#00bcd4')}>✓</Text>
        </View>
        <Text style={[s.titulo, { textAlign: 'center', marginBottom: 12 }]}>E-mail enviado!</Text>
        <Text style={[tema.t(14, '400', SUAVE, 1.5), { textAlign: 'center', maxWidth: 360 }]}>
          Enviamos um link para <Text style={tema.t(14, '600', TITULO)}>{email || 'o e-mail informado'}</Text>. Verifique sua
          caixa de entrada e a pasta de spam.
        </Text>
      </View>
      <View style={{ marginTop: 'auto', paddingVertical: 24 }}>
        <Botao texto="Voltar ao login" aoPressionar={() => router.replace('/login')} />
      </View>
    </MolduraAuth>
  );
}

const criarEstilos = estilos((tema) => ({
  pagina: { flexGrow: 1, padding: 24 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24 },
  topoTitulo: tema.t(18, '600', TITULO),
  titulo: { ...tema.t(26, '700', TITULO), marginBottom: 8 },
  subtitulo: tema.t(14, '400', SUAVE),
  rodapeLink: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, paddingVertical: 24, marginTop: 'auto' },
  erro: tema.t(14, '500', '#dc2626'),
  circulo: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#e6f9fa', alignItems: 'center', justifyContent: 'center' },
  boasVindas: { flexGrow: 1, justifyContent: 'space-between', paddingVertical: 40, paddingHorizontal: 24 },
  boasVindasConteudo: { marginTop: 56, alignItems: 'center' },
}));
