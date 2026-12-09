// Início, Agenda, Consultas e Detalhes da consulta do profissional.

import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Botao, BotaoVoltar, coresDaSituacao } from '../../componentes/basicos';
import { AvisoToast, FolhaConfirmacao, type Aviso } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_PROFISSIONAL, Tela, TelaCarregando } from '../../componentes/navegacao';
import { abrirDetalhesConsulta, EstadoCarga, PainelNotificacoes, SeloSituacao, TopoAba } from '../../componentes/profissional';
import { useAuth } from '../../contexto/AuthContext';
import { usePainelAoFocar, useProfissional } from '../../contexto/ProfissionalContext';
import {
  consultasDoDia,
  consultasDoFiltro,
  datasComAgenda,
  datasComConsulta,
  filtrosConsultas,
  montarDia,
  situacaoDe,
  type FiltroConsultas,
} from '../../servicos/agenda';
import {
  celulasDoMes,
  dataBrasileira,
  dataDeHoje,
  dataLonga,
  dataPorExtenso,
  diaDaSemanaCurto,
  horaAgora,
  MESES_CURTOS,
  nomeDoMes,
  rotuloDia,
  segundaDaSemana,
  somarDias,
} from '../../servicos/datas';
import {
  buscarStatusAgendamento,
  cancelarAgendamento,
  confirmarAgendamento,
  type AgendamentoProfissional,
  type PainelProfissional,
} from '../../servicos/profissional';
import { estilos, sombra, useEstilos, useTema, type Tema } from '../../tema/TemaContext';

const porDataEHora = (a: AgendamentoProfissional, b: AgendamentoProfissional) =>
  `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`);

function formatarData(data: string) {
  const [, mes, dia] = data.split('-');
  return `${Number(dia)} ${MESES_CURTOS[Number(mes) - 1]}`;
}

// ---------- Início ----------

export function InicioProfissionalTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { sair } = useAuth();
  const { painel, carregando, erro, carregar, notificacoes, marcarComoLidas } = usePainelAoFocar();
  const [notificacoesAbertas, setNotificacoesAbertas] = useState(false);

  const resumo = useMemo(() => {
    if (!painel) return null;
    const hoje = dataDeHoje();
    const agora = horaAgora();
    const ativos = painel.agendamentos.filter((a) => a.status !== 'CANCELADO');
    const agendaHoje = ativos.filter((a) => a.data === hoje).sort(porDataEHora);
    const proxima = ativos
      .filter((a) => a.status !== 'REALIZADO' && `${a.data} ${a.hora}` >= `${hoje} ${agora}`)
      .sort(porDataEHora)[0];
    return {
      agendaHoje,
      proxima,
      consultasHoje: agendaHoje.length,
      aguardando: agendaHoje.filter((a) => a.status === 'AGENDADO').length,
      horariosLivres: painel.disponibilidades.filter((d) => d.data === hoje && d.status === 'DISPONIVEL').length,
    };
  }, [painel]);

  async function sairDaConta() {
    await sair();
    router.replace('/login');
  }

  if (carregando && !painel) return <TelaCarregando mensagem="Carregando seus dados..." />;

  if (erro && !painel) {
    return (
      <Tela fundo="#f0fcfd">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }} accessibilityRole="alert">
          <Text style={[tema.t(14, '400', tema.cores.textoSuave, 1.4), { textAlign: 'center' }]}>{erro}</Text>
          <Pressable onPress={() => carregar()} accessibilityRole="button" hitSlop={12}>
            <Text style={tema.t(14, '700', tema.cores.primaria)}>Tentar de novo</Text>
          </Pressable>
          <Pressable onPress={sairDaConta} accessibilityRole="button" hitSlop={12}>
            <Text style={tema.t(14, '700', tema.cores.primaria)}>Sair</Text>
          </Pressable>
        </View>
      </Tela>
    );
  }

  if (!painel || !resumo) return <TelaCarregando />;

  const { profissional } = painel;
  const subtitulo = [profissional.especialidade, profissional.clinica].filter(Boolean).join(' · ');
  const { proxima, agendaHoje } = resumo;
  const temNaoLidas = notificacoes.some((n) => !n.lida);
  const hoje = dataDeHoje();
  const corFim = tema.alto ? '#004e60' : '#0097b8';

  return (
    <Tela fundo="#f0fcfd" fundoTopo={tema.cores.primaria} barraClara>
      <ScrollView>
        <LinearGradient colors={[tema.cores.primaria, corFim]} style={s.topo}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[tema.t(14, '600', '#ffffff'), { opacity: 0.9 }]}>Bem-vindo(a)</Text>
              <Text style={[tema.t(24, '700', '#ffffff', 1.25), { marginTop: 4 }]} accessibilityRole="header">
                {profissional.nome}
              </Text>
              {subtitulo ? <Text style={[tema.t(14, '600', tema.alto ? '#ffffff' : '#e3f7fb'), { marginTop: 4 }]}>{subtitulo}</Text> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable
                onPress={() => setNotificacoesAbertas(true)}
                accessibilityRole="button"
                accessibilityLabel={temNaoLidas ? 'Notificações, há novas' : 'Notificações'}
                style={s.botaoTopo}
              >
                <Text style={tema.t(16)}>🔔</Text>
                {temNaoLidas ? <View style={[s.sinoPonto, { borderColor: corFim }]} /> : null}
              </Pressable>
              <Pressable onPress={sairDaConta} accessibilityRole="button" style={[s.botaoTopo, { width: undefined, paddingHorizontal: 14 }]}>
                <Text style={tema.t(13, '700', '#ffffff')}>Sair</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            {[
              [resumo.consultasHoje, 'Consultas hoje'],
              [resumo.horariosLivres, 'Horários livres'],
              [resumo.aguardando, 'Aguardando'],
            ].map(([numero, rotulo]) => (
              <View key={rotulo} style={s.numero} accessible accessibilityLabel={`${rotulo}: ${numero}`}>
                <Text style={tema.t(26, '700', '#ffffff')}>{numero}</Text>
                <Text style={[tema.t(12, '500', '#ffffff'), { textAlign: 'center' }]}>{rotulo}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>

        <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
          <View style={s.proxima}>
            <View style={s.linhaEntre}>
              <Text style={s.secaoTitulo} accessibilityRole="header">
                PRÓXIMA CONSULTA
              </Text>
              {proxima ? <SeloSituacao status={proxima.status} /> : null}
            </View>
            {proxima ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
                  <View style={s.avatar}>
                    <Text style={tema.t(26)}>🧑</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={tema.t(17, '700', tema.cores.titulo)}>{proxima.pacienteNome}</Text>
                    {proxima.especialidade || profissional.especialidade ? (
                      <Text style={tema.t(14, '400', tema.cores.subtitulo)}>{proxima.especialidade || profissional.especialidade}</Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 4 }}>
                      <Text style={s.quando}>⏰ {proxima.hora}</Text>
                      {proxima.data !== hoje ? <Text style={s.quando}>📅 {formatarData(proxima.data)}</Text> : null}
                      {profissional.clinica ? <Text style={s.quando}>🏥 {profissional.clinica}</Text> : null}
                    </View>
                  </View>
                </View>
                <Botao texto="Ver detalhes" altura={48} raio={16} aoPressionar={() => abrirDetalhesConsulta(proxima)} estilo={{ marginTop: 16 }} />
              </>
            ) : (
              <Text style={s.vazio}>Você não tem consultas futuras agendadas.</Text>
            )}
          </View>

          <View style={{ marginTop: 24 }}>
            <View style={s.linhaEntre}>
              <Text style={s.secaoTitulo} accessibilityRole="header">
                AGENDA DE HOJE
              </Text>
              <Pressable onPress={() => router.replace('/profissional/agenda')} accessibilityRole="link" hitSlop={12}>
                <Text style={tema.t(13, '700', tema.cores.primaria)}>Ver agenda completa →</Text>
              </Pressable>
            </View>
            {agendaHoje.length === 0 ? (
              <Text style={s.vazio}>Nenhuma consulta para hoje.</Text>
            ) : (
              <View style={{ gap: 10, marginTop: 12 }}>
                {agendaHoje.map((consulta) => {
                  const situacao = situacaoDe(consulta.status);
                  const cores = coresDaSituacao(situacao.classe, tema);
                  return (
                    <Pressable
                      key={String(consulta.id)}
                      onPress={() => abrirDetalhesConsulta(consulta)}
                      accessibilityRole="button"
                      accessibilityLabel={`${consulta.hora}, ${consulta.pacienteNome}, ${situacao.rotulo}`}
                      style={({ pressed }) => [s.item, pressed && { opacity: 0.85 }]}
                    >
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cores.ponto }} />
                      <Text style={tema.t(15, '700', tema.cores.titulo)}>{consulta.hora}</Text>
                      <Text style={[tema.t(14, '400', tema.cores.texto), { flex: 1 }]} numberOfLines={1}>
                        {consulta.pacienteNome}
                      </Text>
                      <SeloSituacao status={consulta.status} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
      <BarraNavegacao itens={ITENS_PROFISSIONAL} itemAtivo="inicio" />

      <PainelNotificacoes
        aberto={notificacoesAbertas}
        aoFechar={() => setNotificacoesAbertas(false)}
        notificacoes={notificacoes}
        aoLer={(id) => marcarComoLidas([id])}
        aoLerTodas={() => marcarComoLidas(notificacoes.map((n) => n.id))}
      />
    </Tela>
  );
}

// ---------- Agenda ----------

const VISOES = [
  { id: 'dia', rotulo: 'Dia' },
  { id: 'semana', rotulo: 'Semana' },
  { id: 'mes', rotulo: 'Mês' },
] as const;
type Visao = (typeof VISOES)[number]['id'];

// Seg a Sex da semana; sábado e domingo entram só se tiverem agenda ou forem o dia escolhido
function diasDaSemana(data: string, comAgenda: Set<string>) {
  const segunda = segundaDaSemana(data);
  return [0, 1, 2, 3, 4, 5, 6].map((n) => somarDias(segunda, n)).filter((dia, i) => i < 5 || dia === data || comAgenda.has(dia));
}

function Abas<T extends string>({ opcoes, ativa, aoMudar }: { opcoes: readonly { id: T; rotulo: string }[]; ativa: T; aoMudar: (id: T) => void }) {
  const tema = useTema();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, marginTop: 14, padding: 4, borderRadius: 16, backgroundColor: tema.cores.fundoBotaoVoltar }}>
      {opcoes.map((opcao) => {
        const ativo = opcao.id === ativa;
        return (
          <Pressable
            key={opcao.id}
            onPress={() => aoMudar(opcao.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativo }}
            style={[
              { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
              ativo && { backgroundColor: '#ffffff', ...sombra(0.1, 6, 2) },
            ]}
          >
            <Text style={tema.t(14, '700', ativo ? tema.cores.primaria : tema.cores.subtitulo)}>{opcao.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ListaDoDia({ painel, data, mostrarData }: { painel: PainelProfissional; data: string; mostrarData: boolean }) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const itens = montarDia(painel, data);
  const { especialidade } = painel.profissional;

  return (
    <>
      {mostrarData ? <Text style={[tema.t(13, '700', tema.cores.textoSuave), { marginBottom: 12 }]}>{dataLonga(data)}</Text> : null}
      {itens.length === 0 ? <Text style={s.vazioAgenda}>Nenhum horário cadastrado para este dia.</Text> : null}
      <View style={{ gap: 10 }}>
        {itens.map((item) => {
          if (item.tipo === 'intervalo') {
            return (
              <View key={item.chave} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2, paddingHorizontal: 4 }}>
                <Text style={tema.t(12, '600', tema.cores.subtitulo)}>{item.hora}</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: tema.cores.borda }} />
                <Text style={tema.t(12, '600', tema.cores.subtitulo)}>Intervalo</Text>
              </View>
            );
          }
          if (item.tipo === 'livre') {
            const corLivre = tema.alto ? tema.cores.textoSuave : '#c3d3dc';
            return (
              <View key={item.chave} style={[s.linhaAgenda, s.livre]} accessible accessibilityLabel={`${item.hora}, horário disponível`}>
                <Text style={[tema.t(14, '700', corLivre), { width: 46 }]}>{item.hora}</Text>
                <View style={[s.barra, { backgroundColor: '#dbe7ec' }]} />
                <Text style={tema.t(15, '700', corLivre)}>Horário disponível</Text>
              </View>
            );
          }
          const { consulta } = item;
          const situacao = situacaoDe(consulta.status);
          const cores = coresDaSituacao(situacao.classe, tema);
          return (
            <Pressable
              key={item.chave}
              onPress={() => abrirDetalhesConsulta(consulta)}
              accessibilityRole="button"
              accessibilityLabel={`${item.hora}, ${consulta.pacienteNome}, ${situacao.rotulo}`}
              style={({ pressed }) => [s.linhaAgenda, s.consulta, pressed && { opacity: 0.85 }]}
            >
              <Text style={[tema.t(14, '700', tema.cores.textoSuave), { width: 46 }]}>{item.hora}</Text>
              <View style={[s.barra, { backgroundColor: cores.barra }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={tema.t(15, '700', tema.cores.titulo)} numberOfLines={1}>
                  {consulta.pacienteNome}
                </Text>
                {consulta.especialidade || especialidade ? (
                  <Text style={tema.t(13, '400', tema.cores.subtitulo)}>{consulta.especialidade || especialidade}</Text>
                ) : null}
              </View>
              <SeloSituacao status={consulta.status} />
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const LETRAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const NOMES_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function CalendarioMes({ painel, hoje, data, aoEscolherData }: { painel: PainelProfissional; hoje: string; data: string; aoEscolherData: (d: string) => void }) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const [ano, setAno] = useState(Number(data.slice(0, 4)));
  const [mes, setMes] = useState(Number(data.slice(5, 7)) - 1);
  const comConsulta = datasComConsulta(painel);
  const consultas = consultasDoDia(painel, data);

  function mudarMes(passo: number) {
    const novo = new Date(ano, mes + passo, 1);
    setAno(novo.getFullYear());
    setMes(novo.getMonth());
  }

  function irParaHoje() {
    setAno(Number(hoje.slice(0, 4)));
    setMes(Number(hoje.slice(5, 7)) - 1);
    aoEscolherData(hoje);
  }

  const celulas = celulasDoMes(ano, mes);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celulas.length; i += 7) {
    const semana = celulas.slice(i, i + 7);
    while (semana.length < 7) semana.push(null);
    semanas.push(semana);
  }

  return (
    <>
      <View style={s.calendario}>
        <View style={[s.linhaEntre, { marginBottom: 12 }]}>
          <Pressable onPress={() => mudarMes(-1)} accessibilityRole="button" accessibilityLabel="Mês anterior" hitSlop={4} style={s.seta}>
            <Text style={tema.t(20, '400', tema.cores.texto)}>‹</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={tema.t(15, '700', tema.cores.titulo)}>
              {nomeDoMes(mes)} {ano}
            </Text>
            <Pressable onPress={irParaHoje} accessibilityRole="button" accessibilityLabel="Ir para hoje" hitSlop={10} style={s.botaoHoje}>
              <Text style={tema.t(12, '700', tema.cores.primaria)}>Hoje</Text>
            </Pressable>
          </View>
          <Pressable onPress={() => mudarMes(1)} accessibilityRole="button" accessibilityLabel="Próximo mês" hitSlop={4} style={s.seta}>
            <Text style={tema.t(20, '400', tema.cores.texto)}>›</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {LETRAS_SEMANA.map((letra, i) => (
            <Text key={i} style={[tema.t(12, '700', tema.cores.subtitulo), { flex: 1, textAlign: 'center', paddingBottom: 6 }]} accessibilityLabel={NOMES_SEMANA[i]}>
              {letra}
            </Text>
          ))}
        </View>
        {semanas.map((semana, i) => (
          <View key={i} style={{ flexDirection: 'row', marginBottom: 6 }}>
            {semana.map((dia, j) => {
              if (!dia) return <View key={j} style={{ flex: 1 }} />;
              const escolhido = dia === data;
              const ehHoje = dia === hoje;
              const temConsulta = comConsulta.has(dia);
              return (
                <View key={j} style={{ flex: 1, alignItems: 'center' }}>
                  <Pressable
                    onPress={() => aoEscolherData(dia)}
                    accessibilityRole="button"
                    accessibilityLabel={`${dataBrasileira(dia)}${ehHoje ? ', hoje' : ''}${temConsulta ? ', com consultas' : ''}`}
                    accessibilityState={{ selected: escolhido }}
                    style={[
                      s.diaMes,
                      ehHoje && !escolhido && { borderWidth: 1.5, borderColor: tema.cores.primaria },
                      escolhido && { backgroundColor: tema.cores.primaria },
                    ]}
                  >
                    <Text style={tema.t(14, '600', escolhido ? '#ffffff' : ehHoje ? tema.cores.primaria : tema.cores.texto)}>{Number(dia.slice(8))}</Text>
                    {temConsulta ? (
                      <View style={{ position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: escolhido ? '#ffffff' : tema.cores.primaria }} />
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <Text style={[s.secaoTitulo, { marginTop: 20, marginBottom: 12 }]} accessibilityRole="header">
        CONSULTAS — {dataBrasileira(data)}
      </Text>
      {consultas.length === 0 ? (
        <Text style={s.vazioAgenda}>Nenhuma consulta neste dia.</Text>
      ) : (
        <View style={{ gap: 10 }}>
          {consultas.map((consulta) => {
            const situacao = situacaoDe(consulta.status);
            const cores = coresDaSituacao(situacao.classe, tema);
            return (
              <Pressable
                key={String(consulta.id)}
                onPress={() => abrirDetalhesConsulta(consulta)}
                accessibilityRole="button"
                accessibilityLabel={`${consulta.hora}, ${consulta.pacienteNome}, ${situacao.rotulo}`}
                style={({ pressed }) => [s.linhaAgenda, s.consulta, { minHeight: 52 }, pressed && { opacity: 0.85 }]}
              >
                <View style={[s.barra, { height: 28, alignSelf: 'center', backgroundColor: cores.barra }]} />
                <Text style={tema.t(15, '700', tema.cores.titulo)}>{consulta.hora}</Text>
                <Text style={[tema.t(15, '500', tema.cores.texto), { flex: 1 }]} numberOfLines={1}>
                  {consulta.pacienteNome}
                </Text>
                <SeloSituacao status={consulta.status} />
              </Pressable>
            );
          })}
        </View>
      )}
    </>
  );
}

export function AgendaTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { painel, carregando, erro, carregar } = usePainelAoFocar();
  const hoje = dataDeHoje();
  const [visao, setVisao] = useState<Visao>('dia');
  const [data, setData] = useState(hoje);

  return (
    <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
      <TopoAba titulo="Minha Agenda">
        <Abas opcoes={VISOES} ativa={visao} aoMudar={setVisao} />
      </TopoAba>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
        <EstadoCarga carregando={carregando && !painel} erro={painel ? '' : erro} aoTentar={() => carregar()} textoCarregando="Carregando sua agenda..." />
        {painel ? (
          <>
            {visao === 'semana' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16, flexGrow: 1 }}>
                {diasDaSemana(data, datasComAgenda(painel)).map((dia) => {
                  const ativo = dia === data;
                  return (
                    <Pressable
                      key={dia}
                      onPress={() => setData(dia)}
                      accessibilityRole="button"
                      accessibilityLabel={dataLonga(dia)}
                      accessibilityState={{ selected: ativo }}
                      style={[s.diaSemana, ativo && { backgroundColor: tema.cores.primaria, shadowOpacity: 0, elevation: 0 }]}
                    >
                      <Text style={tema.t(13, '600', ativo ? '#ffffff' : tema.cores.texto)}>{diaDaSemanaCurto(dia)}</Text>
                      <Text style={tema.t(18, '700', ativo ? '#ffffff' : tema.cores.titulo)}>{Number(dia.slice(8))}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            {visao !== 'mes' ? <ListaDoDia painel={painel} data={data} mostrarData={visao === 'dia'} /> : null}
            {visao === 'mes' ? <CalendarioMes painel={painel} hoje={hoje} data={data} aoEscolherData={setData} /> : null}
          </>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PROFISSIONAL} itemAtivo="agenda" />
    </Tela>
  );
}

// ---------- Consultas ----------

function rotuloData(data: string, hoje: string) {
  if (!data) return '—';
  const rotulo = rotuloDia(data, hoje);
  const texto = rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
  return data.slice(0, 4) !== hoje.slice(0, 4) && rotulo !== 'hoje' && rotulo !== 'amanhã' ? `${texto} ${data.slice(0, 4)}` : texto;
}

export function ConsultasProfissionalTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { painel, carregando, erro, carregar } = usePainelAoFocar();
  const hoje = dataDeHoje();
  const [filtro, setFiltro] = useState<FiltroConsultas>('hoje');
  const consultas = painel ? consultasDoFiltro(painel, filtro, hoje) : [];
  const textoVazio = filtrosConsultas.find((f) => f.id === filtro)?.vazio;

  return (
    <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
      <TopoAba titulo="Consultas">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          style={{ marginTop: 14, marginHorizontal: -20 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
        >
          {filtrosConsultas.map((opcao) => {
            const ativo = filtro === opcao.id;
            return (
              <Pressable
                key={opcao.id}
                onPress={() => setFiltro(opcao.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: ativo }}
                style={[s.filtro, ativo && { backgroundColor: tema.cores.primaria }]}
              >
                <Text style={tema.t(14, '700', ativo ? '#ffffff' : tema.cores.textoSuave)}>{opcao.rotulo}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </TopoAba>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
        <EstadoCarga carregando={carregando && !painel} erro={painel ? '' : erro} aoTentar={() => carregar()} textoCarregando="Carregando suas consultas..." />
        {painel && consultas.length === 0 ? <Text style={s.vazioAgenda}>{textoVazio}</Text> : null}
        {painel ? (
          <View style={{ gap: 12 }}>
            {consultas.map((consulta) => {
              const situacao = situacaoDe(consulta.status);
              const especialidade = consulta.especialidade || painel.profissional.especialidade;
              const clinica = consulta.clinica || painel.profissional.clinica;
              return (
                <Pressable
                  key={String(consulta.id)}
                  onPress={() => abrirDetalhesConsulta(consulta)}
                  accessibilityRole="button"
                  accessibilityLabel={`${consulta.pacienteNome}, ${situacao.rotulo}, ${rotuloData(consulta.data, hoje)} às ${consulta.hora || 'horário não informado'}`}
                  style={({ pressed }) => [s.cartaoConsulta, pressed && { opacity: 0.85 }]}
                >
                  <View style={[s.avatar, { backgroundColor: tema.cores.fundoBotaoVoltar }]}>
                    <Text style={tema.t(26)}>🧑</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={s.linhaEntre}>
                      <Text style={[tema.t(16, '700', tema.cores.titulo), { flexShrink: 1 }]} numberOfLines={1}>
                        {consulta.pacienteNome}
                      </Text>
                      <SeloSituacao status={consulta.status} />
                    </View>
                    {especialidade ? <Text style={tema.t(14, '400', tema.cores.subtitulo)}>{especialidade}</Text> : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4, marginTop: 2 }}>
                      <Text style={s.quando}>📅 {rotuloData(consulta.data, hoje)}</Text>
                      <Text style={s.quando}>⏰ {consulta.hora || '—'}</Text>
                      {clinica ? <Text style={s.quando}>🏥 {clinica}</Text> : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PROFISSIONAL} itemAtivo="consultas" />
    </Tela>
  );
}

// ---------- Detalhes da consulta ----------

function situacaoDetalhe(status: string, tema: Tema) {
  switch (status) {
    case 'CONFIRMADO':
      return { titulo: 'Confirmada', icone: '✓', fundo: '#f0fdf4', borda: '#bbf7d0', fundoIcone: tema.cores.fundoSucesso, cor: '#166534' };
    case 'AGENDADO':
      return { titulo: 'Aguardando', icone: '○', fundo: '#fffbeb', borda: '#fde68a', fundoIcone: '#fef3c7', cor: '#92400e' };
    case 'CANCELADO':
      return { titulo: 'Cancelada', icone: '✕', fundo: '#fef2f2', borda: '#fecaca', fundoIcone: '#fee2e2', cor: '#991b1b' };
    case 'REALIZADO':
      return { titulo: 'Realizada', icone: '✓', fundo: '#f8fafc', borda: tema.cores.borda, fundoIcone: tema.cores.fundoBotaoVoltar, cor: tema.cores.texto };
    default:
      return { titulo: status || 'Sem status', icone: '○', fundo: '#f8fafc', borda: tema.cores.borda, fundoIcone: tema.cores.fundoBotaoVoltar, cor: tema.cores.texto };
  }
}

export function DetalhesConsultaProfissionalTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { usuario, painel, carregar } = useProfissional();
  const consulta = painel?.agendamentos.find((a) => String(a.id) === String(id));

  const [status, setStatus] = useState<string | null>(null);
  const [folha, setFolha] = useState<'confirmar' | 'cancelar' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);

  // Mostra o que veio da lista e confere a situação atual na API (o paciente pode ter cancelado)
  useEffect(() => {
    let ativo = true;
    if (!id || id.startsWith('horario-')) return;
    buscarStatusAgendamento(id, usuario.token)
      .then((atual) => {
        if (ativo && atual) setStatus(atual);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [id, usuario.token]);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/profissional/inicio'));

  if (!painel || !consulta) {
    return (
      <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
        <View style={{ padding: 20, gap: 16 }}>
          <BotaoVoltar aoPressionar={voltar} />
          <Text style={tema.t(14, '400', tema.cores.textoSuave)}>{painel ? 'Consulta não encontrada.' : 'Carregando a consulta...'}</Text>
        </View>
      </Tela>
    );
  }

  const profissional = painel.profissional;
  const statusAtual = status ?? consulta.status;
  const situacao = situacaoDetalhe(statusAtual, tema);
  // No modo restrito (backend sem a agenda do profissional) não há consulta real para confirmar/cancelar
  const podeConfirmar = !painel.restrito && statusAtual === 'AGENDADO';
  const podeCancelar = !painel.restrito && (statusAtual === 'AGENDADO' || statusAtual === 'CONFIRMADO');

  const linhas = [
    { icone: '🩺', rotulo: 'Especialidade', valor: consulta.especialidade || profissional.especialidade },
    { icone: '🏥', rotulo: 'Clínica', valor: consulta.clinica || profissional.clinica },
    { icone: '📅', rotulo: 'Data', valor: dataPorExtenso(consulta.data, dataDeHoje()) },
    { icone: '⏰', rotulo: 'Horário', valor: consulta.hora },
  ];

  async function executar(acao: typeof confirmarAgendamento, novoStatus: string, sucesso: { titulo: string; texto: string }) {
    if (!consulta) return;
    setEnviando(true);
    try {
      await acao(consulta.id, usuario.token);
      setStatus(novoStatus);
      setAviso({ tipo: 'sucesso', ...sucesso });
      carregar(true);
    } catch (e) {
      setAviso({ tipo: 'erro', titulo: 'Algo deu errado', texto: e instanceof Error ? e.message : 'Tente novamente.' });
    } finally {
      setEnviando(false);
      setFolha(null);
    }
  }

  return (
    <Tela fundo="#f0fcfd" fundoTopo="#ffffff">
      <View style={{ minHeight: 72, paddingVertical: 16, paddingHorizontal: 20, backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center' }}>
        <BotaoVoltar aoPressionar={voltar} />
        <Text style={[tema.t(16, '700', tema.cores.titulo), { position: 'absolute', left: 70, right: 70, textAlign: 'center' }]} accessibilityRole="header">
          Detalhes da consulta
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 32 }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1, borderRadius: 18, backgroundColor: situacao.fundo, borderColor: situacao.borda }}
          accessible
          accessibilityLabel={`Status atual da consulta: ${situacao.titulo}`}
        >
          <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: situacao.fundoIcone }}>
            <Text style={tema.t(18, '700', situacao.cor)}>{situacao.icone}</Text>
          </View>
          <View>
            <Text style={tema.t(15, '700', situacao.cor)}>{situacao.titulo}</Text>
            <Text style={tema.t(12, '400', tema.cores.textoSuave)}>Status atual da consulta</Text>
          </View>
        </View>

        <View style={s.cartaoDetalhe}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
            <View style={s.avatar}>
              <Text style={tema.t(26)}>🧑</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={tema.t(17, '700', tema.cores.titulo)}>{consulta.pacienteNome}</Text>
              <Text style={tema.t(14, '400', tema.cores.subtitulo)}>Paciente</Text>
            </View>
          </View>
          {linhas.map((linha) => (
            <View key={linha.rotulo} style={s.linhaDetalhe} accessible accessibilityLabel={`${linha.rotulo}: ${linha.valor || 'não informado'}`}>
              <Text style={[tema.t(20), { width: 28, textAlign: 'center' }]}>{linha.icone}</Text>
              <View style={{ flex: 1 }}>
                <Text style={tema.t(12, '400', tema.cores.subtitulo)}>{linha.rotulo}</Text>
                <Text style={tema.t(15, '700', tema.cores.titulo)}>{linha.valor || '—'}</Text>
              </View>
            </View>
          ))}
        </View>

        {painel.restrito ? (
          <View style={s.avisoRestrito} accessibilityRole="text">
            <Text style={tema.t(13, '400', '#8a4b00', 1.5)}>
              Este horário está reservado por um paciente. O servidor ainda não libera para o profissional o nome do paciente nem as ações de
              confirmar ou cancelar a consulta.
            </Text>
          </View>
        ) : null}

        <View style={{ gap: 12, marginTop: 16 }}>
          {podeConfirmar ? <Botao texto="✓ Confirmar atendimento" aoPressionar={() => setFolha('confirmar')} /> : null}
          {podeCancelar ? (
            <Pressable
              onPress={() => setFolha('cancelar')}
              accessibilityRole="button"
              style={({ pressed }) => [s.botaoSecundario, pressed && { opacity: 0.85 }]}
            >
              <Text style={tema.t(16, '700', tema.cores.titulo)}>Cancelar consulta</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <FolhaConfirmacao
        aberta={folha === 'confirmar'}
        titulo="Confirmar atendimento?"
        texto={`Confirmar a consulta de ${consulta.pacienteNome} às ${consulta.hora}?`}
        rotuloConfirmar="Confirmar"
        enviando={enviando}
        aoCancelar={() => setFolha(null)}
        aoConfirmar={() =>
          executar(confirmarAgendamento, 'CONFIRMADO', { titulo: 'Consulta confirmada!', texto: `Atendimento de ${consulta.pacienteNome} confirmado.` })
        }
      />
      <FolhaConfirmacao
        aberta={folha === 'cancelar'}
        titulo="Cancelar consulta?"
        texto={`Deseja cancelar a consulta de ${consulta.pacienteNome} às ${consulta.hora}? O paciente será notificado.`}
        rotuloConfirmar="Cancelar consulta"
        perigo
        enviando={enviando}
        aoCancelar={() => setFolha(null)}
        aoConfirmar={() =>
          executar(cancelarAgendamento, 'CANCELADO', { titulo: 'Consulta cancelada', texto: `A consulta de ${consulta.pacienteNome} foi cancelada.` })
        }
      />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  avisoRestrito: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: '#fff4e5', borderWidth: 1, borderColor: '#fcd9a8' },
  topo: { paddingTop: 24, paddingHorizontal: 20, paddingBottom: 56 },
  botaoTopo: {
    height: 44,
    width: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sinoPonto: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: '#fbbf24', borderWidth: 1.5 },
  numero: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)' },
  proxima: { marginTop: -36, padding: 16, borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.12, 24, 8) },
  linhaEntre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  secaoTitulo: { ...tema.t(12, '700', tema.cores.textoSuave), letterSpacing: 0.5 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: tema.cores.primariaClara, alignItems: 'center', justifyContent: 'center' },
  quando: tema.t(13, '500', tema.cores.textoSuave),
  vazio: { ...tema.t(14, '400', tema.cores.textoSuave), marginTop: 12 },
  vazioAgenda: { ...tema.t(14, '400', tema.cores.textoSuave), paddingVertical: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#ffffff', ...sombra(0.08, 8, 2) },
  linhaAgenda: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  consulta: { backgroundColor: '#ffffff', ...sombra(0.08, 8, 2) },
  livre: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: tema.alto ? tema.cores.borda : '#cfe9ee' },
  barra: { width: 4, alignSelf: 'stretch', borderRadius: 999 },
  diaSemana: {
    flex: 1,
    minWidth: 56,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    ...sombra(0.06, 8, 2),
  },
  calendario: { padding: 16, borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.08, 16, 4) },
  seta: { width: 40, height: 40, borderRadius: 12, backgroundColor: tema.cores.fundoBotaoVoltar, alignItems: 'center', justifyContent: 'center' },
  botaoHoje: { paddingVertical: 3, paddingHorizontal: 10, borderWidth: 1.5, borderColor: tema.cores.primaria, borderRadius: 999 },
  diaMes: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  filtro: { height: 40, paddingHorizontal: 18, borderRadius: 999, backgroundColor: tema.cores.fundoBotaoVoltar, alignItems: 'center', justifyContent: 'center' },
  cartaoConsulta: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16, borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.08, 8, 2) },
  cartaoDetalhe: { marginTop: 16, borderRadius: 20, backgroundColor: '#ffffff', ...sombra(0.08, 16, 4) },
  linhaDetalhe: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: tema.cores.borda },
  botaoSecundario: {
    height: 56,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: tema.cores.borda,
    backgroundColor: '#f0fcfd',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
