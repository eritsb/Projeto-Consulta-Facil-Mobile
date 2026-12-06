// Lista de notificações (não lidas / anteriores), usada pelo paciente e pelo profissional.

import { Pressable, Text, View } from 'react-native';

import type { Notificacao } from '../servicos/notificacoes';
import { estilos, sombra, useEstilos, useTema } from '../tema/TemaContext';

export function Contador({ valor }: { valor: number }) {
  const tema = useTema();
  return (
    <View
      style={{
        minWidth: 22,
        height: 22,
        paddingHorizontal: 6,
        borderRadius: 999,
        backgroundColor: tema.cores.primaria,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={tema.t(12, '700', '#ffffff')}>{valor}</Text>
    </View>
  );
}

export function ItemNotificacao({ notificacao, aoLer }: { notificacao: Notificacao; aoLer: (id: string) => void }) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const naoLida = !notificacao.lida;
  return (
    <Pressable
      onPress={() => aoLer(notificacao.id)}
      accessibilityRole="button"
      accessibilityLabel={`${naoLida ? 'Não lida. ' : ''}${notificacao.titulo}. ${notificacao.texto}${notificacao.quando ? `. ${notificacao.quando}` : ''}`}
      accessibilityHint={naoLida ? 'Toque para marcar como lida' : undefined}
      style={({ pressed }) => [s.item, naoLida && s.itemNaoLido, pressed && { opacity: 0.85 }]}
    >
      <View style={s.icone}>
        <Text style={tema.t(20)}>{notificacao.icone}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={tema.t(15, '700', tema.cores.titulo)}>{notificacao.titulo}</Text>
        <Text style={tema.t(13, '400', tema.cores.textoSuave, 1.4)}>{notificacao.texto}</Text>
        {notificacao.quando ? <Text style={[tema.t(12, '400', tema.cores.subtitulo), { marginTop: 4 }]}>{notificacao.quando}</Text> : null}
      </View>
      {naoLida ? <View style={s.ponto} /> : null}
    </Pressable>
  );
}

export function ListaNotificacoes({
  notificacoes,
  aoLer,
  aoLerTodas,
  mostrarLerTodasNaSecao,
  vazio,
}: {
  notificacoes: Notificacao[];
  aoLer: (id: string) => void;
  aoLerTodas?: () => void;
  mostrarLerTodasNaSecao?: boolean;
  vazio: React.ReactNode;
}) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const naoLidas = notificacoes.filter((n) => !n.lida);
  const anteriores = notificacoes.filter((n) => n.lida);

  if (notificacoes.length === 0) return <>{vazio}</>;

  return (
    <View style={{ gap: 24 }}>
      {naoLidas.length > 0 ? (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
            <View style={s.secao}>
              <Text style={s.secaoTexto} accessibilityRole="header">
                NÃO LIDAS
              </Text>
              <Contador valor={naoLidas.length} />
            </View>
            {mostrarLerTodasNaSecao && aoLerTodas ? (
              <Pressable onPress={aoLerTodas} accessibilityRole="button" hitSlop={12}>
                <Text style={tema.t(13, '700', tema.cores.primaria)}>Marcar todas como lidas</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={{ gap: 12 }}>
            {naoLidas.map((n) => (
              <ItemNotificacao key={n.id} notificacao={n} aoLer={aoLer} />
            ))}
          </View>
        </View>
      ) : null}
      {anteriores.length > 0 ? (
        <View>
          <Text style={[s.secaoTexto, { marginBottom: 12 }]} accessibilityRole="header">
            ANTERIORES
          </Text>
          <View style={{ gap: 12 }}>
            {anteriores.map((n) => (
              <ItemNotificacao key={n.id} notificacao={n} aoLer={aoLer} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const criarEstilos = estilos((tema) => ({
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 20,
    backgroundColor: '#ffffff',
    ...sombra(0.06, 8, 2),
  },
  itemNaoLido: {
    backgroundColor: tema.cores.primariaClara,
    borderColor: tema.alto ? tema.cores.primaria : '#bdeaf3',
    shadowOpacity: 0,
    elevation: 0,
  },
  icone: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  ponto: { width: 8, height: 8, marginTop: 6, borderRadius: 4, backgroundColor: tema.cores.primaria },
  secao: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secaoTexto: { ...tema.t(12, '700', tema.cores.textoSuave), letterSpacing: 0.5 },
}));
