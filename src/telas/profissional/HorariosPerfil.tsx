// Horários (disponibilidade) e Perfil do profissional.

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Botao, BotaoVoltar } from '../../componentes/basicos';
import { CampoTexto, Seletor } from '../../componentes/campos';
import { AvisoToast, Folha, FolhaConfirmacao, type Aviso } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_PROFISSIONAL, Tela } from '../../componentes/navegacao';
import { EstadoCarga } from '../../componentes/profissional';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { useAuth } from '../../contexto/AuthContext';
import { usePainelAoFocar } from '../../contexto/ProfissionalContext';
import { dataDeHoje, dataLonga, somarDias } from '../../servicos/datas';
import { aplicarAlteracao, excluirBloco, montarBlocos, opcoesDeHora, planejarAlteracao, type Bloco } from '../../servicos/disponibilidade';
import { emailValido, formatarCpf, formatarTelefone, telefoneValido } from '../../servicos/formatos';
import { carregarPerfil, registroCompleto, salvarContato, type PerfilProfissional } from '../../servicos/profissional';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

const DIAS_NA_LISTA = 90;

// ---------- Horários ----------

type Formulario = { bloco?: Bloco; data: string; inicio: string; fim: string };

export function HorariosTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario, painel, carregando, erro, carregar } = usePainelAoFocar();
  const hoje = dataDeHoje();

  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [erroFormulario, setErroFormulario] = useState('');
  const [blocoParaExcluir, setBlocoParaExcluir] = useState<Bloco | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);

  const blocosPorData = useMemo(() => {
    if (!painel) return [];
    const grupos: { data: string; blocos: Bloco[] }[] = [];
    montarBlocos(painel.disponibilidades, hoje).forEach((bloco) => {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.data === bloco.data) ultimo.blocos.push(bloco);
      else grupos.push({ data: bloco.data, blocos: [bloco] });
    });
    return grupos;
  }, [painel, hoje]);

  function abrirFormulario(bloco?: Bloco) {
    setErroFormulario('');
    setFormulario(bloco ? { bloco, data: bloco.data, inicio: bloco.horaInicio, fim: bloco.horaFim } : { data: hoje, inicio: '08:00', fim: '12:00' });
  }

  async function salvar() {
    if (!formulario || !painel) return;
    const { bloco, data, inicio, fim } = formulario;
    if (fim <= inicio) {
      setErroFormulario('O horário de fim precisa ser depois do início.');
      return;
    }
    const plano = planejarAlteracao(painel.disponibilidades, { data, inicio, fim }, bloco);
    if (plano.criar.length === 0 && plano.excluir.length === 0) {
      setErroFormulario(bloco ? 'Nenhuma alteração foi feita.' : 'Esses horários já estão cadastrados.');
      return;
    }
    setErroFormulario('');
    setEnviando(true);
    const falhas = await aplicarAlteracao(plano, painel.profissional.id, usuario.token);
    await carregar(true);
    setEnviando(false);
    setFormulario(null);
    setAviso(
      falhas > 0
        ? {
            tipo: 'erro',
            titulo: 'Salvo só em parte',
            texto: `${falhas} horário(s) não puderam ser salvos. Horário que já teve consulta marcada não pode ser excluído. Confira a lista.`,
          }
        : { tipo: 'sucesso', titulo: bloco ? 'Horário atualizado' : 'Horário adicionado', texto: 'Sua disponibilidade foi salva.' },
    );
  }

  async function excluir() {
    if (!blocoParaExcluir) return;
    setEnviando(true);
    const falhas = await excluirBloco(blocoParaExcluir, usuario.token);
    await carregar(true);
    setEnviando(false);
    setBlocoParaExcluir(null);
    setAviso(
      falhas > 0
        ? {
            tipo: 'erro',
            titulo: 'Não foi possível excluir tudo',
            texto: `${falhas} horário(s) continuam na lista. Horário que já teve consulta marcada não pode ser excluído.`,
          }
        : { tipo: 'sucesso', titulo: 'Horário excluído', texto: 'O horário foi removido da sua agenda.' },
    );
  }

  const datas = useMemo(() => {
    const lista = Array.from({ length: DIAS_NA_LISTA }, (_, i) => somarDias(hoje, i));
    if (formulario && !lista.includes(formulario.data)) lista.unshift(formulario.data);
    return lista;
  }, [hoje, formulario]);

  const opcoesHora = opcoesDeHora.map((h) => ({ valor: h, rotulo: h }));

  return (
    <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, backgroundColor: '#ffffff' }}>
        <BotaoVoltar aoPressionar={() => router.replace('/profissional/inicio')} rotulo="Voltar ao início" />
        <Text style={[tema.t(20, '700', tema.cores.titulo), { flex: 1 }]} numberOfLines={1} accessibilityRole="header">
          Disponibilidade
        </Text>
        <Pressable
          onPress={() => abrirFormulario()}
          disabled={!painel}
          accessibilityRole="button"
          accessibilityLabel="Adicionar disponibilidade"
          style={({ pressed }) => [s.adicionar, !painel && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
        >
          <Text style={tema.t(14, '700', '#ffffff')}>+ Adicionar</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
        <EstadoCarga carregando={carregando && !painel} erro={painel ? '' : erro} aoTentar={() => carregar()} textoCarregando="Carregando seus horários..." />
        {painel && blocosPorData.length === 0 ? (
          <Text style={[tema.t(14, '400', tema.cores.textoSuave, 1.5), { paddingVertical: 16 }]}>
            Você ainda não tem horários disponíveis. Toque em &quot;+ Adicionar&quot; para cadastrar.
          </Text>
        ) : null}
        {painel
          ? blocosPorData.map((grupo, i) => (
              <View key={grupo.data} style={{ marginTop: i === 0 ? 0 : 20 }}>
                <Text style={[tema.t(15, '700', tema.cores.texto), { marginBottom: 10 }]} accessibilityRole="header">
                  {dataLonga(grupo.data)}
                </Text>
                <View style={{ gap: 10 }}>
                  {grupo.blocos.map((b) => (
                    <View key={b.chave} style={s.bloco}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={tema.t(17, '700', tema.cores.titulo)}>
                          {b.horaInicio} — {b.horaFim}
                        </Text>
                        {painel.profissional.clinica ? (
                          <Text style={[tema.t(13, '400', tema.cores.subtitulo), { marginTop: 2 }]} numberOfLines={1}>
                            🏥 {painel.profissional.clinica}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => abrirFormulario(b)}
                        accessibilityRole="button"
                        accessibilityLabel={`Editar horário de ${b.horaInicio} a ${b.horaFim}`}
                        hitSlop={5}
                        style={[s.acao, { borderColor: tema.alto ? tema.cores.primaria : '#8fe3f2' }]}
                      >
                        <Text style={tema.t(13, '700', tema.alto ? tema.cores.primaria : '#0097b8')}>Editar</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setBlocoParaExcluir(b)}
                        accessibilityRole="button"
                        accessibilityLabel={`Excluir horário de ${b.horaInicio} a ${b.horaFim}`}
                        hitSlop={5}
                        style={[s.acao, { borderColor: tema.alto ? '#b91c1c' : '#fbc5c5' }]}
                      >
                        <Text style={tema.t(13, '700', tema.alto ? '#b91c1c' : '#ef4444')}>Excluir</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ))
          : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PROFISSIONAL} itemAtivo="horarios" />

      <Folha
        aberta={formulario !== null}
        aoFechar={() => setFormulario(null)}
        titulo={formulario?.bloco ? 'Editar horário' : 'Adicionar disponibilidade'}
        mostrarFechar={false}
        bloqueada={enviando}
      >
        {formulario ? (
          <View style={{ gap: 14 }}>
            <Seletor
              rotulo="Data"
              valor={formulario.data}
              opcoes={datas.map((d) => ({ valor: d, rotulo: dataLonga(d) }))}
              aoMudar={(v) => setFormulario((f) => f && { ...f, data: v })}
            />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Seletor rotulo="Início" valor={formulario.inicio} opcoes={opcoesHora} aoMudar={(v) => setFormulario((f) => f && { ...f, inicio: v })} estilo={{ flex: 1 }} />
              <Seletor rotulo="Fim" valor={formulario.fim} opcoes={opcoesHora} aoMudar={(v) => setFormulario((f) => f && { ...f, fim: v })} estilo={{ flex: 1 }} />
            </View>
            {/* A API não guarda clínica na disponibilidade: ela vem do cadastro do profissional */}
            <Seletor
              rotulo="Clínica"
              valor="clinica"
              opcoes={[{ valor: 'clinica', rotulo: painel?.profissional.clinica || 'Clínica do seu cadastro' }]}
              aoMudar={() => {}}
              desabilitado
            />
            {erroFormulario ? (
              <Text style={tema.t(14, '500', '#dc2626')} accessibilityRole="alert">
                {erroFormulario}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
              <Botao texto="Cancelar" variante="secundario" aoPressionar={() => setFormulario(null)} desabilitado={enviando} estilo={{ flex: 1 }} />
              <Botao texto={enviando ? 'Salvando...' : 'Salvar'} aoPressionar={salvar} desabilitado={enviando} estilo={{ flex: 1 }} />
            </View>
          </View>
        ) : null}
      </Folha>

      <FolhaConfirmacao
        aberta={blocoParaExcluir !== null}
        titulo="Excluir disponibilidade?"
        texto="Este horário será removido da sua agenda. Consultas já agendadas não serão afetadas."
        rotuloConfirmar="Excluir"
        perigo
        enviando={enviando}
        aoCancelar={() => setBlocoParaExcluir(null)}
        aoConfirmar={excluir}
      />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

// ---------- Perfil ----------

function iniciais(nome: string) {
  const palavras = nome
    .replace(/^dra?\.?\s+/i, '')
    .split(/\s+/)
    .filter((p) => p && !['da', 'de', 'do', 'das', 'dos', 'e'].includes(p.toLowerCase()));
  if (palavras.length === 0) return '?';
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[palavras.length - 1][0]).toUpperCase();
}

export function PerfilProfissionalTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario, sair } = useAuth();
  const [perfil, setPerfil] = useState<PerfilProfissional | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState(false);
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [errosCampos, setErrosCampos] = useState<{ telefone?: string; email?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);

  const carregar = useCallback(async () => {
    if (!usuario) return;
    setCarregando(true);
    setErro('');
    try {
      setPerfil(await carregarPerfil(usuario));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar seu perfil.');
    } finally {
      setCarregando(false);
    }
  }, [usuario]);
  useCarregarAoAbrir(carregar);

  function comecarEdicao() {
    if (!perfil) return;
    setTelefone(formatarTelefone(perfil.telefone));
    setEmail(perfil.email);
    setErrosCampos({});
    setEditando(true);
  }

  async function salvar() {
    if (!perfil || !usuario) return;
    const erros: { telefone?: string; email?: string } = {};
    if (!telefoneValido(telefone)) erros.telefone = 'Informe um telefone com DDD, por exemplo (81) 99999-0000.';
    if (!emailValido(email)) erros.email = 'Informe um e-mail válido.';
    setErrosCampos(erros);
    if (Object.keys(erros).length > 0) return;

    // Grava o telefone no mesmo estilo do cadastro: só números, se era assim que estava salvo
    const telefoneFormatado = telefone.trim();
    const comMascara = !perfil.telefone || /\D/.test(perfil.telefone);
    const novo = { telefone: comMascara ? telefoneFormatado : telefoneFormatado.replace(/\D/g, ''), email: email.trim() };
    if (formatarTelefone(novo.telefone) === formatarTelefone(perfil.telefone) && novo.email === perfil.email) {
      setEditando(false);
      return;
    }
    setEnviando(true);
    try {
      await salvarContato(perfil, novo, usuario.token);
      setPerfil({ ...perfil, ...novo, cadastro: { ...perfil.cadastro, ...novo } });
      setEditando(false);
      setAviso({ tipo: 'sucesso', titulo: 'Perfil atualizado', texto: 'Seu telefone e e-mail foram salvos.' });
    } catch (e) {
      setAviso({ tipo: 'erro', titulo: 'Não foi possível salvar', texto: e instanceof Error ? e.message : 'Tente novamente.' });
    } finally {
      setEnviando(false);
    }
  }

  async function sairDaConta() {
    await sair();
    router.replace('/login');
  }

  const registro = perfil ? registroCompleto(perfil.registro, perfil.conselho) : '';
  const subtitulo = perfil ? [perfil.especialidade, registro].filter(Boolean).join(' · ') : '';
  const dados = perfil
    ? [
        { icone: '👤', rotulo: 'Nome completo', valor: perfil.nome },
        { icone: '📋', rotulo: 'CPF', valor: perfil.cpf ? formatarCpf(perfil.cpf) : '', trancado: true },
        { icone: '🏅', rotulo: 'Registro profissional', valor: registro, trancado: true },
        { icone: '⚖️', rotulo: 'Conselho', valor: perfil.conselho, trancado: true },
        { icone: '🩺', rotulo: 'Especialidade', valor: perfil.especialidade },
        { icone: '🏥', rotulo: 'Clínica vinculada', valor: perfil.clinica },
      ]
    : [];

  return (
    <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 20, backgroundColor: '#ffffff' }}>
        <BotaoVoltar aoPressionar={() => router.replace('/profissional/inicio')} rotulo="Voltar ao início" />
        <Text style={[tema.t(22, '700', tema.cores.titulo), { flex: 1 }]} accessibilityRole="header">
          Meu Perfil
        </Text>
        {perfil && !editando ? (
          <Pressable onPress={comecarEdicao} accessibilityRole="button" style={[s.botaoTopo, { borderWidth: 1.5, borderColor: '#8fe3f2', backgroundColor: '#e8fafd' }]}>
            <Text style={tema.t(14, '700', tema.alto ? tema.cores.primaria : '#0097b8')}>Editar perfil</Text>
          </Pressable>
        ) : null}
        {perfil && editando ? (
          <Pressable
            onPress={() => setEditando(false)}
            disabled={enviando}
            accessibilityRole="button"
            style={[s.botaoTopo, { backgroundColor: tema.cores.fundoBotaoVoltar }]}
          >
            <Text style={tema.t(14, '700', tema.cores.texto)}>Cancelar</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <EstadoCarga carregando={carregando} erro={erro} aoTentar={carregar} textoCarregando="Carregando seu perfil..." />
        {perfil && !carregando && !erro ? (
          <>
            <View style={s.resumo}>
              <LinearGradient colors={['#22d3ee', '#0097b8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.avatar}>
                <Text style={tema.t(24, '700', '#ffffff')}>{iniciais(perfil.nome)}</Text>
              </LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={tema.t(18, '700', tema.cores.titulo)}>{perfil.nome}</Text>
                {subtitulo ? <Text style={[tema.t(14, '400', tema.cores.subtitulo), { marginTop: 2 }]}>{subtitulo}</Text> : null}
                {perfil.ativo !== null ? (
                  <Text style={[tema.t(12, '700', perfil.ativo ? tema.cores.sucesso : '#dc2626'), { marginTop: 4 }]}>
                    ● {perfil.ativo ? 'Ativo' : 'Inativo'}
                  </Text>
                ) : null}
              </View>
            </View>

            <Text style={s.secao} accessibilityRole="header">
              DADOS PROFISSIONAIS
            </Text>
            <View style={s.cartao}>
              {dados.map((linha, i) => (
                <View
                  key={linha.rotulo}
                  style={[s.linha, i > 0 && s.linhaBorda]}
                  accessible
                  accessibilityLabel={`${linha.rotulo}: ${linha.valor || 'não informado'}${linha.trancado ? '. Campo bloqueado' : ''}`}
                >
                  <Text style={[tema.t(20), { width: 28, textAlign: 'center' }]}>{linha.icone}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={tema.t(12, '400', tema.cores.subtitulo)}>{linha.rotulo}</Text>
                    <Text style={tema.t(15, '700', tema.cores.titulo)}>{linha.valor || '—'}</Text>
                  </View>
                  {linha.trancado ? <Text style={[tema.t(13), { opacity: 0.8 }]}>🔒</Text> : null}
                </View>
              ))}
            </View>

            <Text style={s.secao} accessibilityRole="header">
              CONTATO
            </Text>
            {!editando ? (
              <View style={s.cartao}>
                <View style={s.linha} accessible accessibilityLabel={`Telefone: ${formatarTelefone(perfil.telefone) || 'não informado'}`}>
                  <Text style={[tema.t(20), { width: 28, textAlign: 'center' }]}>📞</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={tema.t(12, '400', tema.cores.subtitulo)}>Telefone</Text>
                    <Text style={tema.t(15, '700', tema.cores.titulo)}>{formatarTelefone(perfil.telefone) || '—'}</Text>
                  </View>
                </View>
                <View style={[s.linha, s.linhaBorda]} accessible accessibilityLabel={`E-mail: ${perfil.email || 'não informado'}`}>
                  <Text style={[tema.t(20), { width: 28, textAlign: 'center' }]}>✉️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={tema.t(12, '400', tema.cores.subtitulo)}>E-mail</Text>
                    <Text style={tema.t(15, '700', tema.cores.titulo)}>{perfil.email || '—'}</Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={{ gap: 14 }}>
                <CampoTexto
                  rotulo="Telefone"
                  teclado="phone-pad"
                  autoCompletar="tel"
                  placeholder="(81) 99999-0000"
                  valor={telefone}
                  aoMudar={(v) => setTelefone(formatarTelefone(v))}
                  erro={errosCampos.telefone}
                  aparencia={{ altura: 52, borda: 1.5, tamanhoRotulo: 15, pesoRotulo: '600', corRotulo: tema.cores.titulo }}
                />
                <CampoTexto
                  rotulo="E-mail"
                  teclado="email-address"
                  autoCompletar="email"
                  placeholder="seu@email.com"
                  valor={email}
                  aoMudar={setEmail}
                  erro={errosCampos.email}
                  aparencia={{ altura: 52, borda: 1.5, tamanhoRotulo: 15, pesoRotulo: '600', corRotulo: tema.cores.titulo }}
                />
                <Botao texto={enviando ? 'Salvando...' : 'Salvar alterações'} aoPressionar={salvar} desabilitado={enviando} />
              </View>
            )}

            <Pressable onPress={sairDaConta} accessibilityRole="button" style={({ pressed }) => [s.sair, pressed && { opacity: 0.7 }]}>
              <Text style={tema.t(16, '700', '#dc2626')}>Sair da conta</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PROFISSIONAL} itemAtivo="perfil" />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  adicionar: { height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: tema.cores.primaria, alignItems: 'center', justifyContent: 'center' },
  bloco: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#ffffff', ...sombra(0.08, 8, 2) },
  acao: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  botaoTopo: { height: 44, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  resumo: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.08, 16, 4) },
  avatar: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  secao: { ...tema.t(12, '700', tema.cores.subtitulo), letterSpacing: 0.5, marginTop: 20, marginBottom: 10 },
  cartao: { borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.08, 16, 4) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  linhaBorda: { borderTopWidth: 1, borderTopColor: tema.cores.borda },
  sair: {
    marginTop: 24,
    height: 56,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#fecaca',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
