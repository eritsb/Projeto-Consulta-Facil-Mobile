// Início, Agendamentos e Histórico do paciente.

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CartaoAcao, CartaoAtendimento, CartaoEspecialidade } from '../../componentes/cartoes';
import { Seletor } from '../../componentes/campos';
import { BarraNavegacao, ITENS_PACIENTE, Tela } from '../../componentes/navegacao';
import { usePaciente } from '../../contexto/PacienteContext';
import { MESES_CURTOS } from '../../servicos/datas';
import { dataConsulta, dataHoraConsulta, type ConsultaPaciente } from '../../servicos/paciente';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

const porData = (a: ConsultaPaciente, b: ConsultaPaciente) =>
  (dataHoraConsulta(a)?.getTime() ?? 0) - (dataHoraConsulta(b)?.getTime() ?? 0);

export function abrirConsulta(consulta: ConsultaPaciente) {
  router.push({ pathname: '/paciente/consulta/[id]', params: { id: String(consulta.id) } });
}

// Mensagem de erro com "Tentar de novo"
function ErroComTentar({ mensagem, aoTentar }: { mensagem: string; aoTentar: () => void }) {
  const tema = useTema();
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
      <Text style={tema.t(14, '400', tema.cores.texto, 1.5)}>{mensagem}</Text>
      <Pressable onPress={aoTentar} accessibilityRole="button" hitSlop={12}>
        <Text style={[tema.t(14, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
      </Pressable>
    </View>
  );
}

function useAtualizar() {
  const { tentarNovamente, recarregarConsultas, paciente } = usePaciente();
  const [atualizando, setAtualizando] = useState(false);
  const aoPuxar = async () => {
    setAtualizando(true);
    try {
      if (paciente) await recarregarConsultas();
      else tentarNovamente();
    } catch {
      // mantém o que já estava na tela
    } finally {
      setAtualizando(false);
    }
  };
  return { atualizando, aoPuxar };
}

// ---------- Início ----------

export function InicioPacienteTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario, consultasAgendadas, especialidades, estado, erro, tentarNovamente } = usePaciente();
  const { atualizando, aoPuxar } = useAtualizar();

  const nomeCompleto: string = usuario?.nome ?? usuario?.name ?? usuario?.nomeCompleto ?? '';
  const primeiroNome = nomeCompleto.trim().split(/\s+/)[0] || 'Paciente';
  const proximo = [...consultasAgendadas].sort(porData)[0];

  return (
    <Tela>
      <ScrollView
        contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={aoPuxar} tintColor={tema.cores.primaria} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={tema.t(14, '600', tema.cores.textoSuave)}>Olá, {primeiroNome} 👋</Text>
          <Pressable
            onPress={() => router.push('/paciente/notificacoes')}
            accessibilityRole="button"
            accessibilityLabel="Abrir notificações"
            hitSlop={4}
            style={s.sino}
          >
            <Text style={tema.t(16)}>🔔</Text>
          </Pressable>
        </View>
        <Text style={[tema.t(24, '700', tema.cores.titulo, 1.25), { marginTop: 10 }]} accessibilityRole="header">
          Como podemos ajudar você hoje?
        </Text>

        <View style={{ gap: 12, marginTop: 24 }}>
          <CartaoAcao
            icone="🩺"
            titulo="Preciso de atendimento"
            descricao="Responda algumas perguntas e descubra qual atendimento pode ser mais adequado para você."
            destaque
            aoPressionar={() => router.push('/paciente/pre-triagem')}
          />
          <CartaoAcao
            icone="🔍"
            titulo="Já sei o que preciso"
            descricao="Encontre uma especialidade, clínica ou profissional."
            aoPressionar={() => router.push('/paciente/novo-agendamento')}
          />
        </View>

        <View style={{ marginTop: 28 }}>
          <Text style={s.secaoTitulo} accessibilityRole="header">
            PRÓXIMO ATENDIMENTO
          </Text>
          {estado === 'carregando' ? <Text style={s.estado}>Carregando seus atendimentos...</Text> : null}
          {estado === 'erro' ? (
            <ErroComTentar mensagem={erro || 'Não foi possível carregar seus atendimentos.'} aoTentar={tentarNovamente} />
          ) : null}
          {estado === 'ok' && proximo ? <CartaoAtendimento {...proximo} aoPressionar={() => abrirConsulta(proximo)} /> : null}
          {estado === 'ok' && !proximo ? <Text style={s.estado}>Você não possui atendimentos futuros agendados.</Text> : null}
        </View>

        {especialidades.length > 0 ? (
          <View style={{ marginTop: 28 }}>
            <Text style={s.secaoTitulo} accessibilityRole="header">
              ESPECIALIDADES RÁPIDAS
            </Text>
            <View style={s.grade}>
              {especialidades.map((e) => (
                <View key={e.nome} style={s.celula}>
                  <CartaoEspecialidade
                    icone={e.icone}
                    nome={e.nome}
                    aoPressionar={() => router.push({ pathname: '/paciente/novo-agendamento', params: { especialidade: e.nome } })}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PACIENTE} itemAtivo="inicio" />
    </Tela>
  );
}

// ---------- Agendamentos ----------

export function AgendamentosTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { consultasAgendadas, estado, erro, tentarNovamente } = usePaciente();
  const { atualizando, aoPuxar } = useAtualizar();
  const ordenadas = [...consultasAgendadas].sort(porData);

  return (
    <Tela>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={aoPuxar} tintColor={tema.cores.primaria} />}
      >
        <Text style={tema.t(22, '700', tema.cores.titulo)} accessibilityRole="header">
          Meus agendamentos
        </Text>
        <Text style={[tema.t(14, '600', tema.cores.primaria), { marginTop: 4 }]}>Próximas consultas</Text>

        <View style={{ gap: 14, marginTop: 20 }}>
          {estado === 'carregando' ? <Text style={s.estado}>Carregando seus agendamentos...</Text> : null}
          {estado === 'erro' ? (
            <ErroComTentar mensagem={erro || 'Não foi possível carregar seus agendamentos.'} aoTentar={tentarNovamente} />
          ) : null}
          {estado === 'ok' && ordenadas.length === 0 ? <Text style={s.estado}>Você não possui consultas agendadas.</Text> : null}
          {estado === 'ok'
            ? ordenadas.map((c) => <CartaoAtendimento key={c.codigo} {...c} aoPressionar={() => abrirConsulta(c)} />)
            : null}
        </View>
      </ScrollView>
      <BarraNavegacao itens={ITENS_PACIENTE} itemAtivo="agendamentos" />
    </Tela>
  );
}

// ---------- Histórico ----------

const OPCOES_PERIODO = [
  { valor: 'todos', rotulo: 'Todo o período' },
  { valor: '30', rotulo: 'Últimos 30 dias' },
  { valor: '90', rotulo: 'Últimos 90 dias' },
  { valor: '365', rotulo: 'Últimos 12 meses' },
];

function formatarDataHistorico(consulta: ConsultaPaciente) {
  const data = dataConsulta(consulta);
  if (!data) return 'Data não informada';
  return `${String(data.getDate()).padStart(2, '0')} de ${MESES_CURTOS[data.getMonth()]} de ${data.getFullYear()}`;
}

export function HistoricoTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { consultasHistorico, estado, erro, tentarNovamente } = usePaciente();
  const { atualizando, aoPuxar } = useAtualizar();
  const [periodo, setPeriodo] = useState('todos');

  const agora = new Date();
  const filtradas = consultasHistorico
    .filter((c) => {
      const data = dataConsulta(c);
      if (!data) return false;
      if (periodo === 'todos') return true;
      const limite = new Date();
      limite.setHours(0, 0, 0, 0);
      limite.setDate(limite.getDate() - Number(periodo));
      return data >= limite && data <= agora;
    })
    .sort((a, b) => porData(b, a));

  return (
    <Tela fundo="#effbfc">
      <ScrollView
        contentContainerStyle={{ paddingTop: 20, paddingHorizontal: 20, paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={aoPuxar} tintColor={tema.cores.primaria} />}
      >
        <View style={{ marginBottom: 24 }}>
          <Text style={tema.t(22, '700', tema.cores.titulo)} accessibilityRole="header">
            Histórico
          </Text>
          <Text style={[tema.t(14, '600', tema.cores.primaria), { marginTop: 4 }]}>Consultas anteriores</Text>
        </View>

        <Pressable
          onPress={() => router.push('/paciente/triagens')}
          accessibilityRole="button"
          accessibilityLabel="Ver minhas pré-triagens"
          style={({ pressed }) => [s.filtro, { minHeight: 44 }, pressed && { opacity: 0.85 }]}
        >
          <View style={s.filtroIcone}>
            <Text style={tema.t(18)}>🩺</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={tema.t(14, '700', tema.cores.titulo)}>Minhas pré-triagens</Text>
            <Text style={tema.t(12, '400', tema.cores.textoClaro)}>Sugestões da IA salvas na sua conta</Text>
          </View>
          <Text style={tema.t(22, '700', tema.cores.textoSuave)}>›</Text>
        </Pressable>

        <View style={s.filtro}>
          <View style={s.filtroIcone}>
            <Text style={tema.t(20, '400', tema.cores.primaria)}>▣</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#8394ac')}>Período selecionado</Text>
            <Seletor
              rotulo="Selecionar período do histórico"
              esconderRotulo
              valor={periodo}
              opcoes={OPCOES_PERIODO}
              aoMudar={setPeriodo}
              aparencia={{ altura: 28, borda: 0, fundo: 'transparent', raio: 0 }}
              estilo={{ gap: 0, marginLeft: -16 }}
            />
          </View>
        </View>

        {estado === 'carregando' ? <Text style={s.estado}>Carregando seu histórico...</Text> : null}
        {estado === 'erro' ? (
          <ErroComTentar mensagem={erro || 'Não foi possível carregar seu histórico.'} aoTentar={tentarNovamente} />
        ) : null}

        {estado === 'ok' ? (
          <View style={{ gap: 12 }}>
            {filtradas.length > 0 ? (
              filtradas.map((c) => {
                const status = String(c.status || '').trim().toLowerCase();
                const cancelado = status === 'cancelado';
                const rotulo = cancelado ? 'Cancelado' : status === 'realizado' ? 'Realizado' : c.status || 'Anterior';
                return (
                  <Pressable
                    key={c.codigo}
                    onPress={() => abrirConsulta(c)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.especialidade} com ${c.nome}, ${formatarDataHistorico(c)}, ${rotulo}`}
                    style={({ pressed }) => [s.cartaoHistorico, pressed && { opacity: 0.85 }]}
                  >
                    <View style={s.cartaoHistoricoIcone}>
                      <Text style={tema.t(20)}>{c.icone || '🏥'}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <Text style={[tema.t(14, '700', tema.cores.titulo), { flex: 1 }]}>{c.especialidade}</Text>
                        <View style={[s.status, cancelado ? { backgroundColor: '#fff0f1' } : { backgroundColor: '#f1f5f9' }]}>
                          <Text style={tema.t(10, '600', cancelado ? (tema.alto ? '#991b1b' : '#e45a68') : tema.alto ? tema.cores.texto : '#6c859c')}>
                            {rotulo}
                          </Text>
                        </View>
                      </View>
                      <Text style={[tema.t(12, '400', tema.cores.textoClaro), { marginVertical: 4 }]}>{c.nome}</Text>
                      <Text style={tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#91a1b5')}>📅 {formatarDataHistorico(c)}</Text>
                    </View>
                  </Pressable>
                );
              })
            ) : (
              <View style={{ paddingVertical: 40, paddingHorizontal: 20, alignItems: 'center' }}>
                <Text style={tema.t(32)}>📅</Text>
                <Text style={[tema.t(16, '700', tema.cores.titulo), { marginTop: 12, marginBottom: 6 }]}>Nenhuma consulta encontrada</Text>
                <Text style={[tema.t(13, '400', tema.cores.textoClaro), { textAlign: 'center' }]}>
                  Não há consultas registradas no período selecionado.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <BarraNavegacao itens={ITENS_PACIENTE} itemAtivo="historico" />
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  sino: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: tema.cores.fundoBotaoVoltar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secaoTitulo: { ...tema.t(12, '700', tema.cores.textoSuave), letterSpacing: 0.5, marginBottom: 12 },
  estado: tema.t(14, '400', tema.cores.texto, 1.5),
  grade: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  celula: { width: '33.333%', padding: 6 },
  filtro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 14,
    ...sombra(0.04, 8, 2),
  },
  filtroIcone: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#edf8fb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartaoHistorico: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: tema.alto ? tema.cores.borda : '#edf2f7',
    borderRadius: 14,
  },
  cartaoHistoricoIcone: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#f0f6fa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { borderRadius: 20, paddingVertical: 4, paddingHorizontal: 9 },
}));
