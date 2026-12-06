// Peças comuns às telas do profissional.

import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { situacaoDe } from '../servicos/agenda';
import type { AgendamentoProfissional } from '../servicos/profissional';
import { useTema } from '../tema/TemaContext';
import { BotaoVoltar, coresDaSituacao } from './basicos';
import { ListaNotificacoes } from './notificacoes';
import type { Notificacao } from '../servicos/notificacoes';

export function SeloSituacao({ status }: { status: string }) {
  const tema = useTema();
  const situacao = situacaoDe(status);
  const cores = coresDaSituacao(situacao.classe, tema);
  return (
    <View style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: cores.fundo }}>
      <Text style={tema.t(12, '600', cores.cor)}>{situacao.rotulo}</Text>
    </View>
  );
}

export function abrirDetalhesConsulta(consulta: AgendamentoProfissional) {
  router.push({ pathname: '/profissional/detalhes', params: { id: String(consulta.id) } });
}

// Mensagem de carregamento ou de erro com "Tentar de novo"
export function EstadoCarga({ carregando, erro, aoTentar, textoCarregando }: { carregando: boolean; erro: string; aoTentar: () => void; textoCarregando: string }) {
  const tema = useTema();
  if (carregando) return <Text style={[tema.t(14, '400', tema.cores.textoSuave), { paddingVertical: 16 }]}>{textoCarregando}</Text>;
  if (!erro) return null;
  return (
    <View style={{ gap: 8, alignItems: 'flex-start' }} accessibilityRole="alert">
      <Text style={tema.t(14, '400', tema.cores.textoSuave, 1.4)}>{erro}</Text>
      <Pressable onPress={aoTentar} accessibilityRole="button" hitSlop={12}>
        <Text style={tema.t(14, '700', tema.cores.primaria)}>Tentar de novo</Text>
      </Pressable>
    </View>
  );
}

// Topo branco das abas Agenda, Horários, Consultas e Perfil: voltar ao início + título
export function TopoAba({ titulo, children }: { titulo: string; children?: React.ReactNode }) {
  const tema = useTema();
  return (
    <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 14, backgroundColor: '#ffffff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BotaoVoltar aoPressionar={() => router.replace('/profissional/inicio')} rotulo="Voltar ao início" />
        <Text style={[tema.t(22, '700', tema.cores.titulo), { flex: 1 }]} accessibilityRole="header">
          {titulo}
        </Text>
      </View>
      {children}
    </View>
  );
}

// Painel de notificações (ocupa a tela toda no celular, como na versão web)
export function PainelNotificacoes({
  aberto,
  aoFechar,
  notificacoes,
  aoLer,
  aoLerTodas,
}: {
  aberto: boolean;
  aoFechar: () => void;
  notificacoes: Notificacao[];
  aoLer: (id: string) => void;
  aoLerTodas: () => void;
}) {
  const tema = useTema();
  const insets = useSafeAreaInsets();
  const naoLidas = notificacoes.filter((n) => !n.lida).length;
  return (
    <Modal visible={aberto} animationType="slide" onRequestClose={aoFechar} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#f0fcfd' }} accessibilityViewIsModal>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingTop: 16 + insets.top,
            paddingBottom: 16,
            paddingHorizontal: 20,
            backgroundColor: '#ffffff',
          }}
        >
          <BotaoVoltar aoPressionar={aoFechar} rotulo="Fechar notificações" />
          <Text style={[tema.t(20, '700', tema.cores.titulo), { flex: 1 }]} accessibilityRole="header">
            Notificações
          </Text>
          {naoLidas > 0 ? (
            <Pressable onPress={aoLerTodas} accessibilityRole="button" hitSlop={8} style={{ maxWidth: 120 }}>
              <Text style={[tema.t(13, '700', tema.cores.primaria, 1.3), { textAlign: 'right' }]}>Marcar todas como lidas</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 24 + insets.bottom }}>
          <ListaNotificacoes
            notificacoes={notificacoes}
            aoLer={aoLer}
            vazio={<Text style={tema.t(14, '400', tema.cores.textoSuave)}>Você não tem notificações.</Text>}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}
