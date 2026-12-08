// Minhas pré-triagens: histórico das triagens feitas com o assistente (GET /triagens/me).
// Mostra o que o paciente informou, a especialidade sugerida pela IA e se a triagem já virou consulta.

import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { Tela } from '../../componentes/navegacao';
import { useAuth } from '../../contexto/AuthContext';
import { usePaciente } from '../../contexto/PacienteContext';
import { iconeDaEspecialidade } from '../../servicos/catalogo';
import { MESES_CURTOS } from '../../servicos/datas';
import { listarMinhasTriagens, type TriagemSalva } from '../../servicos/triagem';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

type Estado = 'carregando' | 'erro' | 'ok';

const DOR = ['', 'Muito leve', 'Leve', 'Moderada', 'Forte', 'Muito forte'];

function formatarMomento(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return 'Data não informada';
  const hora = `${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
  return `${String(data.getDate()).padStart(2, '0')} de ${MESES_CURTOS[data.getMonth()]} de ${data.getFullYear()}, ${hora}`;
}

export function TriagensTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario } = useAuth();
  const { consultaPorId } = usePaciente();
  const token = usuario?.token ?? null;

  const [triagens, setTriagens] = useState<TriagemSalva[]>([]);
  const [estado, setEstado] = useState<Estado>('carregando');
  const [erro, setErro] = useState('');
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setTriagens(await listarMinhasTriagens(token));
      setEstado('ok');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar suas pré-triagens.');
      setEstado('erro');
    }
  }, [token]);
  useCarregarAoAbrir(carregar);

  const tentarDeNovo = () => {
    setEstado('carregando');
    carregar();
  };

  const aoPuxar = async () => {
    setAtualizando(true);
    await carregar();
    setAtualizando(false);
  };

  return (
    <Tela fundo="#effbfc" fundoTopo="#ffffff">
      <View style={s.topo}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/paciente/inicio'))}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={s.voltar}
        >
          <Text style={[tema.t(28, '700', '#29384e'), { marginTop: -4 }]}>‹</Text>
        </Pressable>
        <Text style={[tema.t(20, '700', tema.cores.titulo), { flex: 1, textAlign: 'center', marginRight: 60 }]} accessibilityRole="header">
          Minhas pré-triagens
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 12 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={aoPuxar} tintColor={tema.cores.primaria} />}
      >
        <Text style={tema.t(13, '400', tema.cores.textoClaro, 1.5)}>
          Cada pré-triagem feita com o assistente fica salva na sua conta, com a especialidade sugerida pela IA.
        </Text>

        {estado === 'carregando' ? <Text style={s.estado}>Carregando suas pré-triagens...</Text> : null}

        {estado === 'erro' ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
            <Text style={s.estado}>{erro}</Text>
            <Pressable onPress={tentarDeNovo} accessibilityRole="button" hitSlop={12}>
              <Text style={[tema.t(14, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
            </Pressable>
          </View>
        ) : null}

        {estado === 'ok' && triagens.length === 0 ? (
          <View style={{ paddingVertical: 48, paddingHorizontal: 12, alignItems: 'center', gap: 8 }}>
            <Text style={tema.t(32)}>🩺</Text>
            <Text style={tema.t(16, '700', tema.cores.titulo)}>Nenhuma pré-triagem ainda</Text>
            <Text style={[tema.t(13, '400', tema.cores.textoClaro, 1.5), { textAlign: 'center' }]}>
              Converse com o assistente para descobrir qual especialidade procurar.
            </Text>
            <Pressable
              onPress={() => router.push('/paciente/pre-triagem')}
              accessibilityRole="button"
              style={({ pressed }) => [s.botao, { marginTop: 8 }, pressed && { opacity: 0.85 }]}
            >
              <Text style={tema.t(14, '700', '#ffffff')}>Fazer pré-triagem</Text>
            </Pressable>
          </View>
        ) : null}

        {estado === 'ok'
          ? triagens.map((t) => (
              <CartaoTriagem key={String(t.idTriagem ?? t.dataHora)} triagem={t} consultaExiste={t.idAgendamento != null && Boolean(consultaPorId(String(t.idAgendamento)))} />
            ))
          : null}

        {estado === 'ok' && triagens.length > 0 ? (
          <Text style={[tema.t(12, '400', tema.cores.textoSuave, 1.5), { marginTop: 4 }]}>
            ⚠️ As sugestões são uma orientação inicial e não substituem a avaliação de um profissional de saúde.
          </Text>
        ) : null}
      </ScrollView>
    </Tela>
  );
}

function CartaoTriagem({ triagem: t, consultaExiste }: { triagem: TriagemSalva; consultaExiste: boolean }) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const especialidade = t.especialidade || 'Clínica Geral';
  const confianca = t.confianca != null ? Math.round(t.confianca) : null;
  const ligada = t.idAgendamento != null;

  const detalhes = [
    t.localizacao ? `📍 ${t.localizacao}` : '',
    t.duracao ? `⏱️ ${t.duracao}` : '',
    t.intensidade ? `Dor ${t.intensidade}/5 (${DOR[t.intensidade] ?? ''})` : '',
  ].filter(Boolean);

  return (
    <View
      style={s.cartao}
      accessible
      accessibilityLabel={`Pré-triagem de ${formatarMomento(t.dataHora)}. Sugestão: ${especialidade}${
        confianca != null ? `, confiança ${confianca}%` : ''
      }. ${ligada ? 'Ligada a uma consulta.' : 'Ainda sem consulta.'}`}
    >
      <Text style={tema.t(11, '600', tema.alto ? tema.cores.textoSuave : '#8394ac')}>📅 {formatarMomento(t.dataHora)}</Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
        <View style={s.icone}>
          <Text style={tema.t(22)}>{iconeDaEspecialidade(especialidade)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={tema.t(11, '400', tema.cores.textoClaro)}>Especialidade sugerida</Text>
          <Text style={tema.t(16, '700', tema.cores.titulo)}>{especialidade}</Text>
        </View>
        {confianca != null ? (
          <View style={s.selo}>
            <Text style={tema.t(12, '700', tema.alto ? tema.cores.primaria : '#0e7490')}>{confianca}%</Text>
          </View>
        ) : null}
      </View>

      {t.sintomas ? (
        <Text style={[tema.t(13, '400', tema.cores.texto, 1.5), { marginTop: 10 }]}>
          <Text style={tema.t(13, '700', tema.cores.texto)}>Sintomas: </Text>
          {t.sintomas}
        </Text>
      ) : null}

      {detalhes.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {detalhes.map((d) => (
            <View key={d} style={s.chip}>
              <Text style={tema.t(11, '600', tema.cores.textoClaro)}>{d}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {t.justificativa ? <Text style={[tema.t(12, '400', tema.cores.textoClaro, 1.5), { marginTop: 10 }]}>{t.justificativa}</Text> : null}

      <View style={s.rodape}>
        {ligada ? (
          <>
            <Text style={[tema.t(12, '700', tema.alto ? tema.cores.texto : '#15803d'), { flex: 1 }]}>
              ✓ Consulta AG-{String(t.idAgendamento).padStart(5, '0')}
            </Text>
            {consultaExiste ? (
              <Pressable
                onPress={() => router.push({ pathname: '/paciente/consulta/[id]', params: { id: String(t.idAgendamento) } })}
                accessibilityRole="button"
                accessibilityLabel="Ver a consulta ligada a esta pré-triagem"
                hitSlop={10}
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text style={[tema.t(13, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Ver consulta</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Text style={[tema.t(12, '600', tema.cores.textoSuave), { flex: 1 }]}>Ainda sem consulta</Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/paciente/novo-agendamento',
                  params: { especialidade, ...(t.idTriagem != null ? { triagem: String(t.idTriagem) } : {}) },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`Agendar ${especialidade} a partir desta pré-triagem`}
              style={({ pressed }) => [s.botao, pressed && { opacity: 0.85 }]}
            >
              <Text style={tema.t(13, '700', '#ffffff')}>Agendar</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const criarEstilos = estilos((tema) => ({
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: '#ffffff',
  },
  voltar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#eff3f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  estado: tema.t(14, '400', tema.cores.texto, 1.5),
  cartao: {
    padding: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 16,
    ...sombra(0.05, 10, 3),
  },
  icone: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#edf8fb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selo: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: tema.alto ? '#ffffff' : '#e0f7fa',
    borderWidth: tema.alto ? 1 : 0,
    borderColor: tema.cores.primaria,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  rodape: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: tema.cores.borda,
  },
  botao: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: tema.cores.primaria,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
