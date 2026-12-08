// Novo agendamento: especialidade -> clínica -> profissional -> data -> horário -> revisão -> sucesso.

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { Seta } from '../../componentes/basicos';
import { Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { usePaciente } from '../../contexto/PacienteContext';
import {
  buscarHorariosDoProfissional,
  carregarCatalogo,
  especialidadesDoCatalogo,
  horariosLivres,
  mesmaEspecialidade,
  primeiroHorarioLivre,
  type Catalogo,
  type Disponibilidade,
  type EspecialidadeDoCatalogo,
  type ProfissionalCatalogo,
} from '../../servicos/catalogo';
import { dataCompleta, dataCurta, dataDeHoje, dataLocal, horaAgora, MESES, paraISO, rotuloProximoHorario } from '../../servicos/datas';
import type { ConsultaPaciente } from '../../servicos/paciente';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ETAPAS = ['especialidades', 'clinicas', 'profissionais', 'data', 'horarios', 'revisao'] as const;
type Etapa = (typeof ETAPAS)[number] | 'sucesso';

const AVATARES = [
  { fundo: '#ccfbf1', cor: '#058b80' },
  { fundo: '#f0d9ff', cor: '#9225c9' },
  { fundo: '#dce9ff', cor: '#2c56c9' },
];

type ClinicaOpcao = { id: string; nome: string; endereco: string; quantidade: number; proximoHorario: string };
type ProfissionalOpcao = ProfissionalCatalogo & { livres: number; proximo?: Disponibilidade };

function iniciais(nome: string) {
  return nome
    .replace(/^(Dr\.|Dra\.)\s*/, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

function gerarCalendario(ano: number, mes: number) {
  const primeiroDia = new Date(ano, mes, 1).getDay();
  const quantidade = new Date(ano, mes + 1, 0).getDate();
  const dias: (number | null)[] = [...Array<null>(primeiroDia).fill(null), ...Array.from({ length: quantidade }, (_, i) => i + 1)];
  while (dias.length % 7 !== 0) dias.push(null);
  return dias;
}

function voltarAoInicio() {
  if (router.canGoBack()) router.back();
  else router.replace('/paciente/inicio');
}

export function NovoAgendamentoTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { especialidade: especialidadeInicial, triagem: idTriagem } = useLocalSearchParams<{ especialidade?: string; triagem?: string }>();
  const { usuario, agendar } = usePaciente();

  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCatalogo, setErroCatalogo] = useState('');
  const [etapa, setEtapa] = useState<Etapa>('especialidades');
  const [busca, setBusca] = useState('');
  const [especialidade, setEspecialidade] = useState<EspecialidadeDoCatalogo | null>(null);
  const [clinica, setClinica] = useState<ClinicaOpcao | null>(null);
  const [profissional, setProfissional] = useState<ProfissionalOpcao | null>(null);
  const [data, setData] = useState<Date | null>(null);
  const [horario, setHorario] = useState<Disponibilidade | null>(null);
  const [mesVisivel, setMesVisivel] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState('');
  const [consultaCriada, setConsultaCriada] = useState<{ especialidade: string; nome: string; clinica: string; data: string; hora: string } | null>(null);
  const [consultaApi, setConsultaApi] = useState<ConsultaPaciente | null>(null);
  const especialidadeAplicada = useRef(false);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroCatalogo('');
    try {
      const dados = await carregarCatalogo(usuario.token);
      if (dados.falhas.includes('profissionais')) {
        throw new Error('Não foi possível carregar os profissionais. Verifique sua conexão e tente de novo.');
      }
      setCatalogo(dados);

      // Veio de um atalho de especialidade na tela inicial: já abre na lista de clínicas
      if (!especialidadeAplicada.current) {
        especialidadeAplicada.current = true;
        const encontrada = especialidadeInicial
          ? especialidadesDoCatalogo(dados, dataDeHoje(), horaAgora()).find((item) => mesmaEspecialidade(item.nome, especialidadeInicial))
          : undefined;
        if (encontrada) {
          setEspecialidade(encontrada);
          setEtapa('clinicas');
        }
      }
    } catch (e) {
      setErroCatalogo(e instanceof Error ? e.message : 'Não foi possível carregar os dados para agendar.');
    } finally {
      setCarregando(false);
    }
  }, [usuario.token, especialidadeInicial]);

  useCarregarAoAbrir(carregar);

  useEffect(() => {
    rolagem.current?.scrollTo({ y: 0, animated: false });
  }, [etapa]);

  const hoje = dataDeHoje();
  const agora = horaAgora();

  const listaEspecialidades = useMemo(() => (catalogo ? especialidadesDoCatalogo(catalogo, hoje, agora) : []), [catalogo, hoje, agora]);

  const clinicasDaEspecialidade = useMemo<ClinicaOpcao[]>(() => {
    if (!catalogo || !especialidade) return [];
    const profissionais = catalogo.profissionais.filter((p) => mesmaEspecialidade(p.especialidade, especialidade.nome));
    const porClinica = new Map<string, ProfissionalCatalogo[]>();
    profissionais.forEach((p) => {
      const chave = String(p.idClinica);
      porClinica.set(chave, [...(porClinica.get(chave) ?? []), p]);
    });
    return [...porClinica.entries()].map(([chave, lista]) => {
      const cadastro = catalogo.clinicas.find((c) => String(c.id) === chave);
      const primeiro = primeiroHorarioLivre(catalogo.disponibilidades, lista.map((p) => p.id), hoje, agora);
      return {
        id: chave,
        nome: cadastro?.nome ?? lista[0].clinicaNome ?? 'Clínica',
        endereco: cadastro?.endereco ?? '',
        quantidade: lista.length,
        proximoHorario: primeiro ? rotuloProximoHorario(primeiro.data, primeiro.horaInicio, hoje) : '',
      };
    });
  }, [catalogo, especialidade, hoje, agora]);

  const profissionaisDaClinica = useMemo<ProfissionalOpcao[]>(() => {
    if (!catalogo || !especialidade || !clinica) return [];
    return catalogo.profissionais
      .filter((p) => mesmaEspecialidade(p.especialidade, especialidade.nome) && String(p.idClinica) === String(clinica.id))
      .map((p) => {
        const livres = horariosLivres(catalogo.disponibilidades, p.id, hoje, agora);
        return { ...p, livres: livres.length, proximo: livres[0] };
      });
  }, [catalogo, especialidade, clinica, hoje, agora]);

  const horariosDoProfissional = useMemo(
    () => (catalogo && profissional ? horariosLivres(catalogo.disponibilidades, profissional.id, hoje, agora) : []),
    [catalogo, profissional, hoje, agora],
  );
  const diasComHorario = useMemo(() => new Set(horariosDoProfissional.map((h) => h.data)), [horariosDoProfissional]);
  const dataISO = data ? paraISO(data) : '';
  const horariosDoDia = data ? horariosDoProfissional.filter((h) => h.data === dataISO) : [];

  const titulos: Record<Etapa, string> = {
    especialidades: 'Especialidades',
    clinicas: especialidade?.nome ?? '',
    profissionais: clinica?.nome ?? '',
    data: profissional?.nome ?? '',
    horarios: data ? `${data.getDate()} de ${MESES[data.getMonth()]}` : 'Horários',
    revisao: 'Revisar agendamento',
    sucesso: 'Agendamento',
  };

  const voltar = useCallback(() => {
    if (etapa === 'sucesso') return voltarAoInicio();
    if (etapa === 'clinicas' && especialidadeInicial) return voltarAoInicio();
    const indice = ETAPAS.indexOf(etapa);
    if (indice <= 0) return voltarAoInicio();
    setErroEnvio('');
    setEtapa(ETAPAS[indice - 1]);
  }, [etapa, especialidadeInicial]);

  // Botão "voltar" do Android volta uma etapa, como o botão da tela
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
        if (enviando) return true;
        voltar();
        return true;
      });
      return () => assinatura.remove();
    }, [voltar, enviando]),
  );

  function escolherEspecialidade(item: EspecialidadeDoCatalogo) {
    setEspecialidade(item);
    setClinica(null);
    setProfissional(null);
    setData(null);
    setHorario(null);
    setEtapa('clinicas');
  }

  function escolherClinica(item: ClinicaOpcao) {
    setClinica(item);
    setProfissional(null);
    setData(null);
    setHorario(null);
    setEtapa('profissionais');
  }

  function escolherProfissional(item: ProfissionalOpcao) {
    setProfissional(item);
    setData(null);
    setHorario(null);
    setErroEnvio('');
    const base = item.proximo?.data ? dataLocal(item.proximo.data) : new Date();
    setMesVisivel(new Date(base.getFullYear(), base.getMonth(), 1));
    setEtapa('data');
  }

  const hojeData = dataLocal(hoje);
  const primeiroMes = new Date(hojeData.getFullYear(), hojeData.getMonth(), 1);
  const ultimoMes = new Date(hojeData.getFullYear(), hojeData.getMonth() + 5, 1);

  function alterarMes(direcao: number) {
    const proximo = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + direcao, 1);
    if (proximo >= primeiroMes && proximo <= ultimoMes) setMesVisivel(proximo);
  }

  async function confirmar() {
    if (!especialidade || !clinica || !profissional || !data || !horario || enviando) return;
    setEnviando(true);
    setErroEnvio('');
    let horarioPerdido = false;
    try {
      // Confere se o horário continua livre antes de reservar
      const atuais = await buscarHorariosDoProfissional(profissional.id, usuario.token);
      const aindaLivre = atuais.some((h) => String(h.id) === String(horario.id) && h.status === 'DISPONIVEL');
      if (!aindaLivre) {
        horarioPerdido = true;
        throw new Error('Esse horário acabou de ser reservado por outra pessoa. Escolha outro.');
      }
      const criada = await agendar({ idProfissional: profissional.id, idDisponibilidade: horario.id, idTriagem: idTriagem || null });
      setConsultaApi(criada);
      setConsultaCriada({
        especialidade: especialidade.nome,
        nome: profissional.nome,
        clinica: clinica.nome,
        data: dataCurta(paraISO(data)),
        hora: horario.horaInicio,
      });
      setEtapa('sucesso');
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível concluir o agendamento.';
      setErroEnvio(mensagem);
      if (horarioPerdido || /reservado|existe mais/i.test(mensagem)) {
        await carregar();
        setHorario(null);
        setEtapa('horarios');
      }
    } finally {
      setEnviando(false);
    }
  }

  const termo = busca.toLocaleLowerCase('pt-BR').trim();
  const especialidadesFiltradas = listaEspecialidades.filter((item) => item.nome.toLocaleLowerCase('pt-BR').includes(termo));
  const calendario = gerarCalendario(mesVisivel.getFullYear(), mesVisivel.getMonth());
  const semanas: (number | null)[][] = [];
  for (let i = 0; i < calendario.length; i += 7) semanas.push(calendario.slice(i, i + 7));

  const nomeMes = `${MESES[mesVisivel.getMonth()]} de ${mesVisivel.getFullYear()}`;

  return (
    <Tela fundo="#effbfc" fundoTopo="#ffffff">
      <View style={s.cabecalho}>
        <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={5} style={s.botaoVoltar}>
          <Seta cor="#19304b" tamanho={9} />
        </Pressable>
        <Text style={[tema.t(13, '700', '#12223c'), { flex: 1, textAlign: 'center' }]} numberOfLines={1} accessibilityRole="header">
          {titulos[etapa]}
        </Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView ref={rolagem} contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        {carregando && !catalogo ? <Text style={s.estado}>Carregando clínicas e profissionais...</Text> : null}
        {erroCatalogo ? (
          <View style={{ gap: 12, paddingVertical: 8 }} accessibilityRole="alert">
            <Text style={tema.t(14, '400', '#dc2626', 1.4)}>{erroCatalogo}</Text>
            <BotaoSecundario texto="Tentar de novo" aoPressionar={carregar} />
          </View>
        ) : null}
        {catalogo && catalogo.falhas.length > 0 ? (
          <Aviso estilo={{ marginTop: 0, marginBottom: 12 }}>
            Alguns dados não carregaram ({catalogo.falhas.join(', ')}). As opções podem estar incompletas.
          </Aviso>
        ) : null}

        {catalogo && etapa === 'especialidades' ? (
          <>
            <Text style={s.h1}>Qual atendimento você procura?</Text>
            <TextInput
              style={s.busca}
              placeholder="⌕  Buscar especialidade..."
              placeholderTextColor={tema.cores.placeholder}
              accessibilityLabel="Buscar especialidade"
              value={busca}
              onChangeText={setBusca}
              autoCorrect={false}
            />
            <View style={{ gap: 8 }}>
              {especialidadesFiltradas.map((item) => (
                <Pressable
                  key={item.nome}
                  onPress={() => escolherEspecialidade(item)}
                  accessibilityRole="button"
                  accessibilityLabel={item.nome}
                  style={({ pressed }) => [s.item, pressed && { opacity: 0.75 }]}
                >
                  <Text style={[tema.t(19), { width: 24, textAlign: 'center' }]}>{item.icone}</Text>
                  <Text style={[tema.t(13, '500', '#1d3654'), { flex: 1 }]}>{item.nome}</Text>
                  <Text style={tema.t(21, '400', '#9aafc1')}>›</Text>
                </Pressable>
              ))}
              {especialidadesFiltradas.length === 0 ? (
                <Text style={s.estado}>
                  {listaEspecialidades.length === 0 ? 'Nenhuma especialidade cadastrada no momento.' : 'Nenhuma especialidade encontrada.'}
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        {catalogo && etapa === 'clinicas' && especialidade ? (
          <>
            <Text style={s.h1}>Escolha onde você quer ser atendido</Text>
            <Text style={s.subtitulo}>
              {clinicasDaEspecialidade.length === 1 ? '1 clínica' : `${clinicasDaEspecialidade.length} clínicas`} com {especialidade.nome}
            </Text>
            <View style={{ gap: 12 }}>
              {clinicasDaEspecialidade.map((item) => (
                <View key={item.id} style={s.cartao}>
                  <Text style={tema.t(13, '700', '#12223c')}>{item.nome}</Text>
                  {item.endereco ? <Text style={s.cartaoTexto}>📍 {item.endereco}</Text> : null}
                  <Text style={[s.cartaoTexto, item.proximoHorario ? { color: tema.alto ? '#065f46' : '#06a18d' } : null]}>
                    {especialidade.nome}   ◷ {item.proximoHorario || 'Sem horários disponíveis no momento'}
                  </Text>
                  <BotaoPrimario
                    texto="Ver horários"
                    desabilitado={!item.proximoHorario}
                    aoPressionar={() => escolherClinica(item)}
                    estilo={{ marginTop: 4 }}
                    rotuloAcessivel={`Ver horários em ${item.nome}`}
                  />
                </View>
              ))}
              {clinicasDaEspecialidade.length === 0 ? (
                <Text style={s.estado}>Nenhuma clínica atende essa especialidade no momento.</Text>
              ) : null}
            </View>
          </>
        ) : null}

        {catalogo && etapa === 'profissionais' && especialidade && clinica ? (
          <>
            <Text style={s.h1}>Escolha o profissional</Text>
            <Text style={s.subtitulo}>
              {especialidade.nome} · {profissionaisDaClinica.length === 1 ? '1 profissional' : `${profissionaisDaClinica.length} profissionais`}
            </Text>
            <View style={{ gap: 8 }}>
              {profissionaisDaClinica.map((item, i) => {
                const avatar = AVATARES[i % 3];
                const desabilitado = item.livres === 0;
                return (
                  <Pressable
                    key={String(item.id)}
                    onPress={() => escolherProfissional(item)}
                    disabled={desabilitado}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: desabilitado }}
                    accessibilityLabel={`${item.nome}${desabilitado ? ', sem horários disponíveis' : ''}`}
                    style={({ pressed }) => [s.item, { padding: 14, backgroundColor: '#f0f9fc' }, desabilitado && { opacity: 0.55 }, pressed && { opacity: 0.75 }]}
                  >
                    <View style={[s.avatar, { backgroundColor: avatar.fundo }]}>
                      <Text style={tema.t(13, '800', avatar.cor)}>{iniciais(item.nome)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={tema.t(12, '700', '#1d3654')}>{item.nome}</Text>
                      {item.crm ? <Text style={s.pequeno}>{item.crm}</Text> : null}
                      {item.proximo ? (
                        <Text style={[s.pequeno, { color: tema.alto ? '#065f46' : '#06a18d' }]}>
                          ✓ Próximo horário: {rotuloProximoHorario(item.proximo.data, item.proximo.horaInicio, hoje)}
                        </Text>
                      ) : (
                        <Text style={s.pequeno}>Sem horários disponíveis no momento</Text>
                      )}
                    </View>
                    <Text style={tema.t(21, '400', '#9aafc1')}>›</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {catalogo && etapa === 'data' && profissional ? (
          <>
            <Text style={s.h1}>Escolha a data</Text>
            <Text style={s.subtitulo}>{nomeMes} · só os dias com horário livre podem ser escolhidos</Text>
            <View style={s.calendario}>
              <View style={s.meses}>
                <BotaoMes direcao="‹" rotulo="Mês anterior" desabilitado={mesVisivel <= primeiroMes} aoPressionar={() => alterarMes(-1)} />
                <Text style={tema.t(12, '700', '#12223c')}>{nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)}</Text>
                <BotaoMes direcao="›" rotulo="Próximo mês" desabilitado={mesVisivel >= ultimoMes} aoPressionar={() => alterarMes(1)} />
              </View>
              <View style={{ flexDirection: 'row' }}>
                {DIAS_SEMANA.map((d) => (
                  <Text key={d} style={[tema.t(10, '400', tema.alto ? tema.cores.textoSuave : '#8299b5'), { flex: 1, textAlign: 'center', paddingVertical: 8 }]}>
                    {d}
                  </Text>
                ))}
              </View>
              {semanas.map((semana, i) => (
                <View key={i} style={{ flexDirection: 'row' }}>
                  {semana.map((dia, j) => {
                    if (dia === null) return <View key={j} style={{ flex: 1, margin: 2.5 }} />;
                    const diaData = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth(), dia);
                    const diaISO = paraISO(diaData);
                    const selecionado = dataISO === diaISO;
                    const livre = diasComHorario.has(diaISO);
                    return (
                      <Pressable
                        key={j}
                        disabled={!livre}
                        onPress={() => {
                          setData(diaData);
                          setHorario(null);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${dia} de ${MESES[mesVisivel.getMonth()]}${livre ? '' : ', sem horário'}`}
                        accessibilityState={{ disabled: !livre, selected: selecionado }}
                        style={[s.dia, !livre && { opacity: 0.2 }, selecionado && s.diaSelecionado]}
                      >
                        <Text style={tema.t(selecionado ? 12 : 11, selecionado ? '800' : '500', selecionado ? '#008ca8' : '#203957')}>{dia}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={s.rodape}>
              <BotaoPrimario texto="Ver horários disponíveis" desabilitado={!data} aoPressionar={() => setEtapa('horarios')} />
            </View>
          </>
        ) : null}

        {catalogo && etapa === 'horarios' && profissional && clinica ? (
          <>
            <Text style={s.h1}>Escolha o horário</Text>
            <Text style={s.subtitulo}>
              {profissional.nome} · {clinica.nome}
            </Text>
            <View style={s.legenda}>
              <Text style={s.pequeno}>🔵 Selecionado</Text>
              <Text style={s.pequeno}>◯ Disponível</Text>
            </View>
            {erroEnvio ? <Aviso erro>{erroEnvio}</Aviso> : null}
            <View style={[s.gradeHorarios, erroEnvio ? { marginTop: 16 } : null]}>
              {horariosDoDia.map((slot) => {
                const ativo = horario?.id === slot.id;
                return (
                  <View key={String(slot.id)} style={{ width: '33.333%', padding: 5.5 }}>
                    <Pressable
                      onPress={() => {
                        setHorario(slot);
                        setErroEnvio('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Horário ${slot.horaInicio}`}
                      accessibilityState={{ selected: ativo }}
                      style={[s.slot, ativo && s.slotAtivo]}
                    >
                      <Text style={tema.t(12, ativo ? '800' : '500', ativo ? '#008da7' : '#1d3554')}>{slot.horaInicio}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
            {horariosDoDia.length === 0 ? (
              <Text style={s.estado}>Não há mais horários livres nesse dia. Volte e escolha outra data.</Text>
            ) : null}
            <View style={s.rodape}>
              <BotaoPrimario texto="Confirmar horário" desabilitado={!horario} aoPressionar={() => setEtapa('revisao')} />
            </View>
          </>
        ) : null}

        {catalogo && etapa === 'revisao' && especialidade && profissional && clinica && data && horario ? (
          <>
            <Text style={s.h1}>Confira seu agendamento</Text>
            <Text style={s.subtitulo}>Verifique os dados antes de confirmar.</Text>
            <View style={s.resumo}>
              {[
                [especialidade.icone, 'Especialidade', especialidade.nome],
                ['👨‍⚕️', 'Profissional', profissional.nome],
                ['🏥', 'Clínica', clinica.nome],
                ['📍', 'Endereço', clinica.endereco || 'Não informado'],
                ['🗓️', 'Data', dataCompleta(dataISO)],
                ['⏰', 'Horário', horario.horaInicio],
              ].map(([icone, rotulo, valor], i, lista) => (
                <View
                  key={rotulo}
                  style={[s.resumoLinha, i === lista.length - 1 && { borderBottomWidth: 0 }]}
                  accessible
                  accessibilityLabel={`${rotulo}: ${valor}`}
                >
                  <Text style={tema.t(19)}>{icone}</Text>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={tema.t(10, '400', tema.cores.textoClaro)}>{rotulo}</Text>
                    <Text style={tema.t(12, '700', '#12223c')}>{valor}</Text>
                  </View>
                </View>
              ))}
            </View>
            <Aviso>Ao confirmar, o horário é reservado para você e o profissional confirma o atendimento em seguida.</Aviso>
            {erroEnvio ? <Aviso erro>{erroEnvio}</Aviso> : null}
            <View style={s.rodape}>
              <BotaoPrimario texto={enviando ? 'Agendando...' : 'Confirmar agendamento'} aoPressionar={confirmar} desabilitado={enviando} />
              <BotaoSecundario texto="Alterar dados" aoPressionar={() => setEtapa('especialidades')} desabilitado={enviando} />
            </View>
          </>
        ) : null}

        {etapa === 'sucesso' && consultaCriada ? (
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 55, gap: 10 }}>
            <View style={s.check}>
              <Text style={tema.t(40, '400', '#14aa60')}>✓</Text>
            </View>
            <Text style={[s.h1, { textAlign: 'center' }]} accessibilityRole="header">
              Agendamento realizado!
            </Text>
            <Text style={[tema.t(12, '400', tema.cores.textoClaro, 1.4), { textAlign: 'center', marginBottom: 12 }]}>
              Seu horário foi reservado e está aguardando a confirmação do profissional.
            </Text>
            <View style={[s.resumo, { width: '100%' }]}>
              {[
                ['Especialidade', consultaCriada.especialidade],
                ['Profissional', consultaCriada.nome],
                ['Clínica', consultaCriada.clinica],
                ['Data e horário', `${consultaCriada.data} · ${consultaCriada.hora}`],
              ].map(([rotulo, valor], i, lista) => (
                <View key={rotulo} style={[s.resumoFinal, i === lista.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={tema.t(11, '400', tema.cores.textoClaro)}>{rotulo}</Text>
                  <Text style={[tema.t(11, '700', '#12223c'), { flexShrink: 1, textAlign: 'right' }]}>{valor}</Text>
                </View>
              ))}
            </View>
            <View style={[s.rodape, { width: '100%' }]}>
              <BotaoPrimario
                texto="Ver agendamento"
                aoPressionar={() => {
                  if (consultaApi) {
                    router.replace({ pathname: '/paciente/consulta/[id]', params: { id: String(consultaApi.id) } });
                  } else {
                    router.replace('/paciente/agendamentos');
                  }
                }}
              />
              <BotaoSecundario texto="Voltar ao início" aoPressionar={() => router.replace('/paciente/inicio')} />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Tela>
  );
}

// ---------- Peças desta tela ----------

function BotaoPrimario({
  texto,
  aoPressionar,
  desabilitado,
  estilo,
  rotuloAcessivel,
}: {
  texto: string;
  aoPressionar: () => void;
  desabilitado?: boolean;
  estilo?: StyleProp<ViewStyle>;
  rotuloAcessivel?: string;
}) {
  const tema = useTema();
  const fundo = tema.alto ? tema.cores.primaria : '#00b5d0';
  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? texto}
      accessibilityState={{ disabled: Boolean(desabilitado) }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          borderRadius: 10,
          backgroundColor: fundo,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 10,
          opacity: desabilitado ? 0.42 : pressed ? 0.85 : 1,
        },
        estilo,
      ]}
    >
      <Text style={tema.t(12, '700', '#ffffff')}>{texto}</Text>
    </Pressable>
  );
}

function BotaoSecundario({ texto, aoPressionar, desabilitado }: { texto: string; aoPressionar: () => void; desabilitado?: boolean }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(desabilitado) }}
      style={({ pressed }) => ({
        minHeight: 44,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: tema.alto ? tema.cores.borda : '#d9e5ed',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 10,
        opacity: desabilitado ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={tema.t(12, '600', '#25435e')}>{texto}</Text>
    </Pressable>
  );
}

function BotaoMes({ direcao, rotulo, desabilitado, aoPressionar }: { direcao: string; rotulo: string; desabilitado: boolean; aoPressionar: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: desabilitado }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: desabilitado ? 0.2 : 1 }}
    >
      <Text style={tema.t(25, '400', tema.alto ? tema.cores.primaria : '#00a9c5')}>{direcao}</Text>
    </Pressable>
  );
}

function Aviso({ children, erro, estilo }: { children: React.ReactNode; erro?: boolean; estilo?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <View
      accessibilityRole={erro ? 'alert' : undefined}
      style={[
        {
          borderWidth: 1,
          borderColor: erro ? '#fecaca' : '#c9e1ff',
          backgroundColor: erro ? '#fee2e2' : '#f1f7ff',
          padding: 12,
          borderRadius: 11,
          marginTop: 16,
        },
        estilo,
      ]}
    >
      <Text style={tema.t(11, '400', erro ? '#991b1b' : tema.alto ? '#1e3a8a' : '#4a76c2', 1.5)}>{children}</Text>
    </View>
  );
}

const criarEstilos = estilos((tema) => ({
  cabecalho: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  botaoVoltar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#eef3f7', alignItems: 'center', justifyContent: 'center' },
  conteudo: { flexGrow: 1, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 22 },
  h1: { ...tema.t(19, '800', '#12223c', 1.3), marginBottom: 5 },
  subtitulo: { ...tema.t(12, '400', tema.cores.textoClaro), marginBottom: 16 },
  estado: { ...tema.t(14, '400', tema.cores.textoSuave, 1.4), paddingVertical: 8 },
  busca: {
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#eef1f6',
    borderRadius: 12,
    backgroundColor: '#f9fbfd',
    padding: 13,
    minHeight: 46,
    marginTop: 8,
    marginBottom: 15,
    ...tema.t(13, '400', '#12223c'),
  },
  item: {
    borderRadius: 12,
    backgroundColor: '#f1fbfd',
    paddingVertical: 15,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  cartao: {
    padding: 13,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e6eff5',
    ...sombra(0.04, 6, 2),
  },
  cartaoTexto: { ...tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#8297af'), marginVertical: 6 },
  avatar: { width: 45, height: 45, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pequeno: tema.t(10, '400', tema.alto ? tema.cores.textoSuave : '#8197ae'),
  calendario: { backgroundColor: '#f9fbfe', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 8 },
  meses: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5, marginBottom: 4 },
  dia: {
    flex: 1,
    aspectRatio: 1,
    margin: 2.5,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaSelecionado: { borderColor: '#00b6d2', backgroundColor: '#dffaff' },
  rodape: { marginTop: 'auto', paddingTop: 20, gap: 10 },
  legenda: { flexDirection: 'row', justifyContent: 'space-between', gap: 5, flexWrap: 'wrap', marginTop: 6, marginBottom: 16 },
  gradeHorarios: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5.5 },
  slot: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#e8f0f6',
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotAtivo: { backgroundColor: '#dffaff', borderColor: '#00b6d2' },
  resumo: { borderRadius: 13, backgroundColor: '#f8fafc', paddingVertical: 4, paddingHorizontal: 14 },
  resumoLinha: { flexDirection: 'row', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#e8edf2', paddingVertical: 11 },
  resumoFinal: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e7edf4' },
  check: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#e6fbef', alignItems: 'center', justifyContent: 'center' },
}));
