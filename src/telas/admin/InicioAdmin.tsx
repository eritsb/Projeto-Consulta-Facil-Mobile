// Painel do administrador: totais, relatório (.xlsx) e atividade recente.

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Botao, Logo } from '../../componentes/basicos';
import { CampoData } from '../../componentes/campos';
import { Folha } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_ADMIN, Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { useAuth } from '../../contexto/AuthContext';
import {
  calcularPainelAdmin,
  carregarBaseAdmin,
  compartilharArquivo,
  gerarRelatorioXlsx,
  montarAtividades,
  nomeDoRelatorio,
  periodoPadrao,
  TOTAL_FONTES,
  type BaseAdmin,
} from '../../servicos/admin';
import type { Usuario } from '../../servicos/autenticacao';
import { paraISO } from '../../servicos/datas';
import { dataBrParaISO, isoParaDataBr } from '../../servicos/formatos';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

const ROTULOS_FALHAS: Record<string, string> = {
  clinicas: 'clínicas',
  profissionais: 'profissionais',
  pacientes: 'pacientes',
  administradores: 'administradores',
  agendamentos: 'agendamentos',
  disponibilidades: 'horários',
};

const PERIODOS = [
  { id: '7', rotulo: '7 dias' },
  { id: 'mes', rotulo: 'Este mês' },
  { id: 'personalizado', rotulo: 'Personalizado' },
];

const numero = (valor: number | null | undefined) => (valor == null ? '—' : valor.toLocaleString('pt-BR'));

// Topo branco com a marca, usado em todas as telas do administrador
export function TopoAdmin({ aoSair }: { aoSair?: () => void }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: '#ffffff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        <Logo tamanho={44} decorativa />
        <View>
          <Text style={tema.t(17, '700', tema.cores.titulo)}>Consulta Fácil</Text>
          <Text style={tema.t(13, '400', tema.cores.textoSuave)}>Painel administrativo</Text>
        </View>
      </View>
      {aoSair ? (
        <Pressable
          onPress={aoSair}
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 16, backgroundColor: tema.cores.fundoBotaoVoltar }}
        >
          <Text style={tema.t(14, '600', tema.cores.textoSuave)}>Sair</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function InicioAdminTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario: usuarioAuth, sair } = useAuth();
  const usuario = usuarioAuth as Usuario;

  const [base, setBase] = useState<BaseAdmin | null>(null);
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'ok'>('carregando');
  const [atualizando, setAtualizando] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);
  const [tipoPeriodo, setTipoPeriodo] = useState('mes');
  const [periodo, setPeriodo] = useState(() => {
    const p = periodoPadrao('mes');
    return { inicio: isoParaDataBr(p.inicio), fim: isoParaDataBr(p.fim) };
  });
  const [erroRelatorio, setErroRelatorio] = useState('');
  const [gerando, setGerando] = useState(false);

  const carregar = useCallback(async () => {
    setEstado((atual) => (atual === 'ok' ? atual : 'carregando'));
    try {
      const dados = await carregarBaseAdmin(usuario);
      setBase(dados);
      // Se nada carregou, o problema é conexão ou sessão, não "painel vazio"
      setEstado(dados.falhas.length === TOTAL_FONTES ? 'erro' : 'ok');
    } catch {
      setEstado('erro');
    }
  }, [usuario]);
  useCarregarAoAbrir(carregar);

  async function puxarParaAtualizar() {
    setAtualizando(true);
    await carregar();
    setAtualizando(false);
  }

  const painel = useMemo(() => (base ? calcularPainelAdmin(base) : null), [base]);
  const atividades = useMemo(() => (base ? montarAtividades(base) : []), [base]);
  const nome = base?.nomeAdmin || usuario?.nome || 'Admin';
  const falhas = base?.falhas ?? [];
  const semFalhas = estado === 'ok' && falhas.length === 0;

  function definirPeriodo(tipo: string) {
    const p = periodoPadrao(tipo);
    setPeriodo({ inicio: isoParaDataBr(p.inicio), fim: isoParaDataBr(p.fim) });
  }

  function abrirModal() {
    setTipoPeriodo('mes');
    definirPeriodo('mes');
    setErroRelatorio('');
    setModalAberto(true);
  }

  function escolherPeriodo(tipo: string) {
    setTipoPeriodo(tipo);
    setErroRelatorio('');
    if (tipo !== 'personalizado') definirPeriodo(tipo);
  }

  async function baixarRelatorio() {
    setErroRelatorio('');
    const inicio = dataBrParaISO(periodo.inicio);
    const fim = dataBrParaISO(periodo.fim);
    if (!inicio || !fim) return setErroRelatorio('Informe a data inicial e a data final (DD/MM/AAAA).');
    if (inicio > fim) return setErroRelatorio('A data inicial não pode ser depois da data final.');
    if (!base || falhas.includes('agendamentos') || falhas.includes('disponibilidades')) {
      return setErroRelatorio('Não foi possível carregar os agendamentos. Atualize a tela e tente de novo.');
    }
    const { arquivo, total } = gerarRelatorioXlsx(base, inicio, fim);
    if (total === 0) return setErroRelatorio('Não há agendamentos nesse período.');
    setGerando(true);
    try {
      await compartilharArquivo(nomeDoRelatorio(inicio, fim), arquivo);
      setModalAberto(false);
    } catch (e) {
      setErroRelatorio(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.');
    } finally {
      setGerando(false);
    }
  }

  async function sairDaConta() {
    await sair();
    router.replace('/login');
  }

  const hoje = paraISO(new Date());
  const cartoes = [
    { icone: '🏥', valor: painel?.totais.clinicas, rotulo: 'Clínicas' },
    { icone: '🧑‍⚕️', valor: painel?.totais.profissionais, rotulo: 'Profissionais' },
    { icone: '🩺', valor: painel?.totais.especialidades, rotulo: 'Especialidades' },
    { icone: '👤', valor: painel?.totais.usuarios, rotulo: 'Usuários' },
  ];
  const coresPonto = { verde: '#22c55e', azul: tema.cores.primaria, cinza: '#cbd5e1' };

  return (
    <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
      <TopoAdmin aoSair={sairDaConta} />
      <ScrollView
        contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxarParaAtualizar} tintColor={tema.cores.primaria} />}
      >
        <LinearGradient colors={tema.alto ? ['#006a82', '#004e60'] : ['#00b8dd', '#0090b5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.boasVindas}>
          <Text style={[tema.t(14, '400', '#ffffff'), { opacity: 0.9 }]}>Painel administrativo</Text>
          <Text style={[tema.t(24, '700', '#ffffff', 1.25), { marginTop: 4, marginBottom: 8 }]} accessibilityRole="header">
            Bem-vindo, {nome}
          </Text>
          <Text style={tema.t(13, '400', '#ffffff')}>
            {estado === 'carregando' ? 'Carregando os dados da plataforma...' : null}
            {estado === 'erro' ? 'Não foi possível carregar os dados da plataforma.' : null}
            {semFalhas ? 'Plataforma operando normalmente ●' : null}
            {estado === 'ok' && falhas.length > 0 ? 'Alguns dados não puderam ser carregados.' : null}
          </Text>
        </LinearGradient>

        {estado === 'erro' ? (
          <View style={s.aviso} accessibilityRole="alert">
            <Text style={tema.t(14, '400', '#8a4b00', 1.4)}>Verifique sua conexão ou entre novamente.</Text>
            <Pressable onPress={carregar} accessibilityRole="button" hitSlop={10}>
              <Text style={[tema.t(14, '700', '#8a4b00'), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
            </Pressable>
          </View>
        ) : null}
        {estado === 'ok' && falhas.length > 0 ? (
          <View style={s.aviso} accessibilityRole="alert">
            <Text style={tema.t(14, '400', '#8a4b00', 1.4)}>
              Sem resposta de: {falhas.map((f) => ROTULOS_FALHAS[f]).join(', ')}. Os números relacionados aparecem como &quot;—&quot;.
            </Text>
            <Pressable onPress={carregar} accessibilityRole="button" hitSlop={10}>
              <Text style={[tema.t(14, '700', '#8a4b00'), { textDecorationLine: 'underline' }]}>Atualizar</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={s.cartoes} accessibilityLabel="Totais da plataforma">
          {cartoes.map((cartao) => (
            <View key={cartao.rotulo} style={s.cartaoCelula}>
              <View style={[s.cartaoBase, { padding: 16, gap: 4 }]} accessible accessibilityLabel={`${cartao.rotulo}: ${estado === 'carregando' ? 'carregando' : numero(cartao.valor)}`}>
                <View style={[s.icone, { marginBottom: 6 }]}>
                  <Text style={tema.t(20)}>{cartao.icone}</Text>
                </View>
                <Text style={tema.t(28, '700', tema.cores.titulo)}>{estado === 'carregando' ? '...' : numero(cartao.valor)}</Text>
                <Text style={tema.t(14, '400', tema.cores.textoClaro)}>{cartao.rotulo}</Text>
              </View>
            </View>
          ))}
        </View>

        <Pressable
          onPress={abrirModal}
          disabled={estado === 'carregando'}
          accessibilityRole="button"
          accessibilityLabel="Relatórios. Exporte os dados por período"
          style={({ pressed }) => [s.cartaoBase, s.relatorios, estado === 'carregando' && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
        >
          <View style={[s.icone, { width: 48, height: 48, borderRadius: 14 }]}>
            <Text style={tema.t(22)}>📄</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={tema.t(17, '700', tema.cores.titulo)}>Relatórios</Text>
            <Text style={tema.t(13, '400', tema.cores.textoClaro)}>Exporte os dados por período</Text>
          </View>
          <View style={s.baixarIcone}>
            <Text style={tema.t(18, '700', '#ffffff')}>↓</Text>
          </View>
        </Pressable>

        <Text style={[s.tituloSecao, { marginTop: 24, marginBottom: 10 }]} accessibilityRole="header">
          ATIVIDADE RECENTE
        </Text>
        {estado === 'ok' && atividades.length === 0 ? (
          <Text style={tema.t(14, '400', tema.cores.textoSuave)}>Ainda não há atividade registrada na plataforma.</Text>
        ) : null}
        <View style={{ gap: 10 }}>
          {atividades.map((item) => (
            <View key={item.chave} style={[s.cartaoBase, s.atividade]} accessible accessibilityLabel={`${item.titulo}. ${item.detalhe}. ${item.tempo}`}>
              <View style={[s.icone, { backgroundColor: tema.cores.fundoBotaoVoltar, marginBottom: 0 }]}>
                <Text style={tema.t(18)}>{item.icone}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={tema.t(15, '700', tema.cores.titulo)}>{item.titulo}</Text>
                <Text style={tema.t(13, '400', tema.cores.textoSuave)}>{item.detalhe}</Text>
              </View>
              {item.tempo ? (
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={tema.t(13, '400', tema.cores.textoClaro)}>{item.tempo}</Text>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: coresPonto[item.cor] }} />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>
      <BarraNavegacao itens={ITENS_ADMIN} itemAtivo="inicio" />

      <Folha aberta={modalAberto} aoFechar={() => setModalAberto(false)} titulo="Baixar relatório" subtitulo="Escolha o período dos dados da plataforma." bloqueada={gerando}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Período" style={{ flexDirection: 'row', gap: 8 }}>
          {PERIODOS.map((opcao) => {
            const ativo = tipoPeriodo === opcao.id;
            return (
              <Pressable
                key={opcao.id}
                onPress={() => escolherPeriodo(opcao.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: ativo }}
                style={[s.periodo, ativo && { borderColor: tema.cores.primaria, backgroundColor: tema.cores.primariaClara }]}
              >
                <Text style={tema.t(14, '600', ativo ? tema.cores.primaria : tema.cores.texto)}>{opcao.rotulo}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          <CampoData
            rotulo="Data inicial"
            valor={periodo.inicio}
            aoMudar={(v) => setPeriodo((p) => ({ ...p, inicio: v }))}
            editavel={tipoPeriodo === 'personalizado'}
            estilo={{ flex: 1 }}
            aparencia={{ altura: 48, raio: 12, tamanhoRotulo: 13, pesoRotulo: '600' }}
          />
          <CampoData
            rotulo="Data final"
            valor={periodo.fim}
            aoMudar={(v) => setPeriodo((p) => ({ ...p, fim: v }))}
            editavel={tipoPeriodo === 'personalizado'}
            estilo={{ flex: 1 }}
            aparencia={{ altura: 48, raio: 12, tamanhoRotulo: 13, pesoRotulo: '600' }}
          />
        </View>
        <View style={s.tipoRelatorio}>
          <View style={[s.icone, { backgroundColor: '#ffffff', marginBottom: 0, ...sombra(0.1, 4, 1) }]}>
            <Text style={tema.t(18)}>📄</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={tema.t(15, '700', tema.cores.titulo)}>Relatório geral da plataforma</Text>
            <Text style={tema.t(13, '400', tema.cores.textoSuave)}>Planilha .xlsx compatível com Excel e Planilhas</Text>
          </View>
        </View>
        {erroRelatorio ? (
          <Text style={[tema.t(14, '500', '#b3261e'), { marginTop: 12 }]} accessibilityRole="alert">
            {erroRelatorio}
          </Text>
        ) : null}
        <Botao texto={gerando ? 'Gerando...' : 'Baixar relatório'} aoPressionar={baixarRelatorio} desabilitado={gerando} estilo={{ marginTop: 16 }} />
        <Text style={[tema.t(12, '400', tema.cores.textoSuave, 1.4), { marginTop: 10, textAlign: 'center' }]}>
          Inclui os agendamentos com data entre {periodo.inicio || '...'} e {periodo.fim || '...'} (hoje é {isoParaDataBr(hoje)}).
        </Text>
      </Folha>
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  boasVindas: { padding: 20, borderRadius: 20 },
  aviso: { marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#fff4e5', gap: 4 },
  cartoes: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginTop: 10 },
  cartaoCelula: { width: '50%', padding: 6 },
  cartaoBase: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 18, ...sombra(0.05, 14, 4) },
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#e8fbfd', alignItems: 'center', justifyContent: 'center' },
  relatorios: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  baixarIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: tema.cores.primaria, alignItems: 'center', justifyContent: 'center' },
  tituloSecao: { ...tema.t(12, '700', tema.cores.textoClaro), letterSpacing: 0.5 },
  atividade: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  periodo: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipoRelatorio: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#f8fafc' },
}));
