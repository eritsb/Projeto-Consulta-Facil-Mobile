// Detalhes da consulta, reagendamento (escolha da data) e horários disponíveis.

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Botao, BotaoVoltar, LinhaInfo } from '../../componentes/basicos';
import { Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { usePaciente } from '../../contexto/PacienteContext';
import { buscarHorariosDoProfissional, horariosLivres, type Disponibilidade } from '../../servicos/catalogo';
import { dataDeHoje, dataLocal, horaAgora, MESES, paraISO } from '../../servicos/datas';
import type { ConsultaPaciente } from '../../servicos/paciente';
import { estilos, useEstilos, useTema, type Tema } from '../../tema/TemaContext';

const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function voltar(padrao: '/paciente/agendamentos' | '/paciente/inicio' = '/paciente/agendamentos') {
  if (router.canGoBack()) router.back();
  else router.replace(padrao);
}

// Consulta da URL; enquanto a lista carrega mostra aviso
function useConsultaDaRota(): { consulta: ConsultaPaciente | undefined; carregando: boolean } {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { consultaPorId, estado } = usePaciente();
  return { consulta: consultaPorId(String(id)), carregando: estado === 'carregando' };
}

function ConsultaNaoEncontrada({ carregando }: { carregando: boolean }) {
  const tema = useTema();
  return (
    <Tela>
      <View style={{ padding: 20, gap: 20 }}>
        <BotaoVoltar aoPressionar={() => voltar()} />
        <Text style={tema.t(14, '400', tema.cores.textoSuave, 1.5)} accessibilityRole={carregando ? undefined : 'alert'}>
          {carregando ? 'Carregando a consulta...' : 'Não encontramos essa consulta. Ela pode ter sido alterada.'}
        </Text>
      </View>
    </Tela>
  );
}

// ---------- Detalhes ----------

function avisoDoStatus(consulta: ConsultaPaciente, tema: Tema) {
  switch (consulta.statusApi) {
    case 'CONFIRMADO':
      return { titulo: 'Consulta confirmada', icone: '✓', fundo: tema.cores.fundoSucesso, cor: tema.cores.sucesso, codigo: tema.cores.sucesso };
    case 'AGENDADO':
      return { titulo: 'Aguardando confirmação do profissional', icone: '⏳', fundo: '#fef3c7', cor: '#92400e', codigo: '#92400e' };
    case 'CANCELADO':
      return { titulo: 'Consulta cancelada', icone: '✕', fundo: '#fee2e2', cor: '#991b1b', codigo: '#991b1b' };
    case 'REALIZADO':
      return { titulo: 'Consulta realizada', icone: '✓', fundo: tema.cores.fundoBotaoVoltar, cor: tema.cores.texto, codigo: tema.cores.textoSuave };
    default:
      return {
        titulo: `Consulta ${String(consulta.status || '').toLowerCase()}`,
        icone: '•',
        fundo: tema.cores.fundoSucesso,
        cor: tema.cores.sucesso,
        codigo: tema.cores.sucesso,
      };
  }
}

export function DetalhesConsultaPacienteTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { consulta, carregando } = useConsultaDaRota();
  const { cancelar } = usePaciente();
  const [confirmando, setConfirmando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState('');

  if (!consulta) return <ConsultaNaoEncontrada carregando={carregando} />;

  const aviso = avisoDoStatus(consulta, tema);
  const ativa = consulta.statusApi === 'AGENDADO' || consulta.statusApi === 'CONFIRMADO';
  const bloqueada = consulta.clinicaAtiva === false || consulta.especialidadeAtiva === false;

  async function confirmarCancelamento() {
    if (!consulta) return;
    setCancelando(true);
    setErro('');
    try {
      await cancelar(consulta);
      router.dismissAll();
      router.replace('/paciente/historico');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível cancelar. Tente novamente.');
      setCancelando(false);
    }
  }

  return (
    <Tela>
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 32 }}>
        <View style={s.topoCentro}>
          <View style={{ position: 'absolute', left: 0 }}>
            <BotaoVoltar aoPressionar={() => voltar()} />
          </View>
          <Text style={tema.t(16, '600', tema.cores.titulo)} accessibilityRole="header">
            Detalhes
          </Text>
        </View>

        <View style={[s.aviso, { backgroundColor: aviso.fundo }]} accessible accessibilityLabel={`${aviso.titulo}. Código ${consulta.codigo}`}>
          <View style={s.avisoIcone}>
            <Text style={tema.t(14, '700', aviso.cor)}>{aviso.icone}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={tema.t(14, '700', aviso.cor)}>{aviso.titulo}</Text>
            <Text style={[tema.t(12, '400', aviso.codigo), { marginTop: 2 }]}>Código: {consulta.codigo}</Text>
          </View>
        </View>

        <View style={s.lista}>
          <LinhaInfo icone={consulta.icone || '🩺'} rotulo="Especialidade" valor={consulta.especialidade} />
          <LinhaInfo icone="👨‍⚕️" rotulo="Profissional" valor={consulta.nome} />
          {consulta.crm ? <LinhaInfo icone="🪪" rotulo="Registro profissional" valor={consulta.crm} /> : null}
          <LinhaInfo icone="🏥" rotulo="Clínica" valor={consulta.clinica || 'Não informada'} />
          <LinhaInfo icone="📍" rotulo="Endereço" valor={consulta.endereco || 'Não informado'} />
          <LinhaInfo icone="📅" rotulo="Data" valor={consulta.dataCompleta} />
          <LinhaInfo icone="⏰" rotulo="Horário" valor={consulta.hora} ultima />
        </View>

        {ativa ? (
          <View style={{ marginTop: 24, gap: 12 }}>
            {bloqueada ? (
              <Text style={tema.t(13, '600', '#b91c1c', 1.4)} accessibilityRole="text">
                {consulta.clinicaAtiva === false ? 'Esta clínica' : 'Esta especialidade'} está indisponível para novos
                agendamentos no momento, por isso não é possível reagendar. Você ainda pode cancelar esta consulta.
              </Text>
            ) : (
              <Botao
                texto="Reagendar"
                aoPressionar={() => router.push({ pathname: '/paciente/reagendar/[id]', params: { id: String(consulta.id) } })}
              />
            )}

            {!confirmando ? (
              <Pressable
                onPress={() => setConfirmando(true)}
                accessibilityRole="button"
                style={({ pressed }) => [s.cancelar, pressed && { opacity: 0.6 }]}
              >
                <Text style={tema.t(14, '600', '#dc2626')}>Cancelar agendamento</Text>
              </Pressable>
            ) : (
              <View style={s.confirmar}>
                <Text style={tema.t(14, '700', '#c0392b')}>Cancelar agendamento?</Text>
                <Text style={[tema.t(13, '400', '#c0392b'), { marginTop: 2 }]}>Esta ação não pode ser desfeita.</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <Pressable
                    onPress={() => {
                      setConfirmando(false);
                      setErro('');
                    }}
                    disabled={cancelando}
                    accessibilityRole="button"
                    style={[s.confirmarBotao, { borderWidth: 1, borderColor: '#f6c6c6', backgroundColor: '#ffffff' }]}
                  >
                    <Text style={tema.t(14, '700', '#c0392b')}>Não cancelar</Text>
                  </Pressable>
                  <Pressable
                    onPress={confirmarCancelamento}
                    disabled={cancelando}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: cancelando }}
                    style={[s.confirmarBotao, { backgroundColor: '#c0392b', opacity: cancelando ? 0.7 : 1 }]}
                  >
                    <Text style={tema.t(14, '700', '#ffffff')}>{cancelando ? 'Cancelando...' : 'Sim, cancelar'}</Text>
                  </Pressable>
                </View>
                {erro ? (
                  <Text style={[tema.t(13, '600', '#b91c1c'), { marginTop: 12 }]} accessibilityRole="alert">
                    {erro}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
    </Tela>
  );
}

// ---------- Horários do profissional (compartilhado por Reagendar e Horários) ----------

function useHorariosLivres(consulta: ConsultaPaciente | undefined) {
  const { usuario } = usePaciente();
  const [disponibilidades, setDisponibilidades] = useState<Disponibilidade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const idProfissional = consulta?.idProfissional;

  const carregar = useCallback(async () => {
    if (idProfissional == null) {
      setCarregando(false);
      setErro('Não foi possível identificar o profissional desta consulta.');
      return;
    }
    setCarregando(true);
    setErro('');
    try {
      setDisponibilidades(await buscarHorariosDoProfissional(idProfissional, usuario.token));
    } catch {
      setErro('Não foi possível carregar os horários do profissional.');
    } finally {
      setCarregando(false);
    }
  }, [idProfissional, usuario.token]);

  useCarregarAoAbrir(carregar);

  const livres = useMemo(
    () => (idProfissional == null ? [] : horariosLivres(disponibilidades, idProfissional, dataDeHoje(), horaAgora())),
    [disponibilidades, idProfissional],
  );
  return { livres, carregando, erro, carregar };
}

// ---------- Reagendar: escolha da data ----------

export function ReagendarTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { consulta, carregando: carregandoConsulta } = useConsultaDaRota();
  const { livres, carregando, erro, carregar } = useHorariosLivres(consulta);

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const [mesAtual, setMesAtual] = useState(() => new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [diaEscolhido, setDiaEscolhido] = useState<number | null>(null);
  const diasComHorario = useMemo(() => new Set(livres.map((h) => h.data)), [livres]);

  if (!consulta) return <ConsultaNaoEncontrada carregando={carregandoConsulta} />;

  const ano = mesAtual.getFullYear();
  const mes = mesAtual.getMonth();
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
  const quantidadeDias = new Date(ano, mes + 1, 0).getDate();
  const dias: (number | null)[] = [
    ...Array<null>(primeiroDiaSemana).fill(null),
    ...Array.from({ length: quantidadeDias }, (_, i) => i + 1),
  ];
  while (dias.length % 7 !== 0) dias.push(null);
  const semanas: (number | null)[][] = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));

  const mesAnteriorBloqueado = ano === hoje.getFullYear() && mes === hoje.getMonth();

  function mudarMes(direcao: number) {
    setMesAtual(new Date(ano, mes + direcao, 1));
    setDiaEscolhido(null);
  }

  function verHorarios() {
    if (!diaEscolhido || !consulta) return;
    router.push({
      pathname: '/paciente/horarios/[id]',
      params: { id: String(consulta.id), data: paraISO(new Date(ano, mes, diaEscolhido)) },
    });
  }

  const desabilitado = !diaEscolhido || carregando;

  return (
    <Tela>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotaoVoltar aoPressionar={() => voltar()} />
          <Text style={[tema.t(15, '700', tema.cores.titulo), { flex: 1 }]}>{consulta.nome}</Text>
        </View>

        <Text style={[tema.t(19, '700', tema.cores.titulo), { marginTop: 22, marginBottom: 12 }]} accessibilityRole="header">
          Escolha a data
        </Text>

        {carregando ? <Text style={s.avisoTexto}>Carregando horários de {consulta.nome}...</Text> : null}
        {erro ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            <Text style={[s.avisoTexto, { color: '#b91c1c' }]}>{erro}</Text>
            <Pressable onPress={carregar} accessibilityRole="button" hitSlop={12}>
              <Text style={[tema.t(13, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
            </Pressable>
          </View>
        ) : null}
        {!carregando && !erro && livres.length === 0 ? (
          <Text style={s.avisoTexto}>Este profissional não tem horários livres no momento.</Text>
        ) : null}
        {!carregando && !erro && livres.length > 0 ? (
          <Text style={s.avisoTexto}>Só os dias com horário livre podem ser escolhidos.</Text>
        ) : null}

        <View style={s.navegacaoMes}>
          <Pressable
            onPress={() => mudarMes(-1)}
            disabled={mesAnteriorBloqueado}
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            accessibilityState={{ disabled: mesAnteriorBloqueado }}
            hitSlop={4}
            style={[s.botaoMes, mesAnteriorBloqueado && { opacity: 0.35 }]}
          >
            <Text style={tema.t(22, '400', tema.cores.primaria)}>‹</Text>
          </Pressable>
          <Text style={[tema.t(15, '700', tema.cores.titulo), { flex: 1, textAlign: 'center' }]}>
            {MESES[mes].charAt(0).toUpperCase() + MESES[mes].slice(1)} de {ano}
          </Text>
          <Pressable onPress={() => mudarMes(1)} accessibilityRole="button" accessibilityLabel="Próximo mês" hitSlop={4} style={s.botaoMes}>
            <Text style={tema.t(22, '400', tema.cores.primaria)}>›</Text>
          </Pressable>
        </View>

        <View style={{ marginTop: 18 }}>
          <View style={{ flexDirection: 'row', paddingBottom: 10 }}>
            {DIAS_DA_SEMANA.map((d) => (
              <Text key={d} style={[tema.t(11, '600', tema.cores.textoSuave), { flex: 1, textAlign: 'center' }]}>
                {d}
              </Text>
            ))}
          </View>
          {semanas.map((semana, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {semana.map((dia, j) => {
                if (dia === null) return <View key={j} style={{ flex: 1 }} />;
                const dataDia = new Date(ano, mes, dia);
                const indisponivel = dataDia < hoje || !diasComHorario.has(paraISO(dataDia));
                const selecionado = dia === diaEscolhido;
                return (
                  <View key={j} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
                    <Pressable
                      onPress={() => setDiaEscolhido(dia)}
                      disabled={indisponivel}
                      accessibilityRole="button"
                      accessibilityLabel={`${dia} de ${MESES[mes]}${indisponivel ? ', sem horário' : ''}`}
                      accessibilityState={{ disabled: indisponivel, selected: selecionado }}
                      style={[s.dia, selecionado && s.diaSelecionado]}
                    >
                      <Text
                        style={[
                          tema.t(13, '600', selecionado ? tema.cores.primaria : indisponivel ? tema.cores.placeholder : tema.cores.titulo),
                          indisponivel && { textDecorationLine: 'line-through' },
                        ]}
                      >
                        {dia}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={{ marginTop: 'auto', paddingTop: 24 }}>
          <Pressable
            onPress={verHorarios}
            disabled={desabilitado}
            accessibilityRole="button"
            accessibilityState={{ disabled: desabilitado }}
            style={[s.botaoClaro, desabilitado && s.botaoClaroDesabilitado]}
          >
            <Text style={tema.t(16, '700', desabilitado ? tema.cores.textoClaro : '#ffffff')}>Ver horários disponíveis</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Tela>
  );
}

// ---------- Horários disponíveis no dia escolhido ----------

export function HorariosDisponiveisTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { data } = useLocalSearchParams<{ data: string }>();
  const { consulta, carregando: carregandoConsulta } = useConsultaDaRota();
  const { reagendar } = usePaciente();
  const { livres, carregando, erro: erroCarga, carregar } = useHorariosLivres(consulta);
  const [selecionado, setSelecionado] = useState<Disponibilidade | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  if (!consulta) return <ConsultaNaoEncontrada carregando={carregandoConsulta} />;

  const doDia = livres.filter((h) => h.data === data);
  const dataSelecionada = data ? dataLocal(String(data)) : null;
  const dataFormatada = dataSelecionada
    ? `${dataSelecionada.getDate()} de ${MESES[dataSelecionada.getMonth()]} de ${dataSelecionada.getFullYear()}`
    : '';

  const periodos = [
    { titulo: 'Manhã', lista: doDia.filter((h) => h.horaInicio < '12:00') },
    { titulo: 'Tarde', lista: doDia.filter((h) => h.horaInicio >= '12:00' && h.horaInicio < '18:00') },
    { titulo: 'Noite', lista: doDia.filter((h) => h.horaInicio >= '18:00') },
  ].filter((p) => p.lista.length > 0);

  async function confirmar() {
    if (!selecionado || enviando || !consulta) return;
    setEnviando(true);
    setErro('');
    try {
      await reagendar(consulta, selecionado.id);
      router.dismissAll();
      router.replace('/paciente/agendamentos');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível reagendar. Tente novamente.');
      setEnviando(false);
    }
  }

  const desabilitado = !selecionado || enviando;

  return (
    <Tela>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotaoVoltar aoPressionar={() => voltar()} />
          <Text style={tema.t(18, '700', tema.cores.titulo)} accessibilityRole="header">
            Horários disponíveis
          </Text>
        </View>

        <View style={s.resumo}>
          <Text style={tema.t(17, '700', tema.cores.titulo)}>{consulta.nome}</Text>
          <Text style={[tema.t(14, '400', tema.cores.textoSuave), { marginTop: 6 }]}>{consulta.especialidade}</Text>
          <Text style={[tema.t(14, '400', tema.cores.textoSuave), { marginTop: 6 }]}>📅 {dataFormatada}</Text>
        </View>

        {carregando ? <Text style={[s.avisoTexto, { marginTop: 14 }]}>Carregando horários...</Text> : null}
        {erroCarga ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 14 }}>
            <Text style={[s.avisoTexto, { color: '#b91c1c' }]}>{erroCarga}</Text>
            <Pressable onPress={carregar} accessibilityRole="button" hitSlop={12}>
              <Text style={[tema.t(13, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
            </Pressable>
          </View>
        ) : null}

        {periodos.map((periodo) => (
          <View key={periodo.titulo} style={{ marginTop: 26 }}>
            <Text style={[tema.t(15, '700', tema.cores.titulo), { marginBottom: 14 }]} accessibilityRole="header">
              {periodo.titulo}
            </Text>
            <View style={s.grade}>
              {periodo.lista.map((h) => {
                const ativo = selecionado?.id === h.id;
                return (
                  <View key={String(h.id)} style={s.gradeCelula}>
                    <Pressable
                      onPress={() => {
                        setSelecionado(h);
                        setErro('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Horário ${h.horaInicio}`}
                      accessibilityState={{ selected: ativo }}
                      style={[s.horario, ativo && s.horarioAtivo]}
                    >
                      <Text style={tema.t(14, '600', ativo ? tema.cores.primaria : tema.cores.texto)}>{h.horaInicio}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {!carregando && !erroCarga && periodos.length === 0 ? (
          <Text style={[tema.t(12, '400', tema.cores.textoSuave), { marginTop: 14 }]}>
            Não há horários livres nesse dia. Volte e escolha outra data.
          </Text>
        ) : null}
        {erro ? (
          <Text style={[tema.t(12, '600', '#b91c1c'), { marginTop: 14 }]} accessibilityRole="alert">
            {erro}
          </Text>
        ) : null}

        <View style={{ marginTop: 'auto', paddingTop: 24 }}>
          <Pressable
            onPress={confirmar}
            disabled={desabilitado}
            accessibilityRole="button"
            accessibilityState={{ disabled: desabilitado }}
            style={[s.botaoClaro, desabilitado && s.botaoClaroDesabilitado]}
          >
            <Text style={tema.t(16, '700', desabilitado ? tema.cores.textoClaro : '#ffffff')}>
              {enviando ? 'Reagendando...' : 'Confirmar reagendamento'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  topoCentro: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16 },
  avisoIcone: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  lista: { marginTop: 20, paddingVertical: 4, paddingHorizontal: 16, borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 16 },
  cancelar: { height: 50, alignItems: 'center', justifyContent: 'center' },
  confirmar: { padding: 16, borderRadius: 16, backgroundColor: '#fdecec', borderWidth: 1, borderColor: '#f6c6c6' },
  confirmarBotao: { flex: 1, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avisoTexto: { ...tema.t(13, '400', tema.cores.textoSuave, 1.4), marginBottom: 12 },
  navegacaoMes: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  botaoMes: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dia: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  diaSelecionado: { borderColor: tema.cores.primaria, backgroundColor: tema.cores.primariaClara },
  botaoClaro: {
    minHeight: 56,
    borderRadius: 20,
    backgroundColor: tema.alto ? tema.cores.primaria : '#8adbe8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  botaoClaroDesabilitado: { backgroundColor: '#d6e8eb' },
  resumo: { marginTop: 24, padding: 18, borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 18 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gradeCelula: { width: '33.333%', padding: 5 },
  horario: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  horarioAtivo: { backgroundColor: tema.cores.primariaClara, borderColor: tema.cores.primaria },
}));
