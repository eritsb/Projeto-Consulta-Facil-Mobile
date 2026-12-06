// Moldura das telas e barra de navegação inferior (paciente, profissional e administrador).

import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTema } from '../tema/TemaContext';

// Tela com área segura. "fundoTopo" pinta a faixa do relógio (ex.: topo branco ou azul).
export function Tela({
  children,
  fundo = '#ffffff',
  fundoTopo,
  barraClara,
  estilo,
}: {
  children: ReactNode;
  fundo?: string;
  fundoTopo?: string;
  barraClara?: boolean;
  estilo?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: fundo }}>
      <StatusBar style={barraClara ? 'light' : 'dark'} />
      <SafeAreaView edges={['top']} style={{ backgroundColor: fundoTopo ?? fundo }} />
      <View style={[{ flex: 1 }, estilo]}>{children}</View>
    </View>
  );
}

export function TelaCarregando({ mensagem = 'Carregando...' }: { mensagem?: string }) {
  const tema = useTema();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#ffffff' }}>
      <ActivityIndicator color={tema.cores.primaria} size="large" />
      <Text style={tema.t(14, '400', tema.cores.textoSuave)}>{mensagem}</Text>
    </View>
  );
}

export type ItemNavegacao = { id: string; rotulo: string; icone: string; rota: Href };

export const ITENS_PACIENTE: ItemNavegacao[] = [
  { id: 'inicio', rotulo: 'Início', icone: '🏠', rota: '/paciente/inicio' },
  { id: 'agendamentos', rotulo: 'Agendamentos', icone: '📅', rota: '/paciente/agendamentos' },
  { id: 'historico', rotulo: 'Histórico', icone: '⏱️', rota: '/paciente/historico' },
  { id: 'perfil', rotulo: 'Perfil', icone: '👤', rota: '/paciente/perfil' },
];

export const ITENS_PROFISSIONAL: ItemNavegacao[] = [
  { id: 'inicio', rotulo: 'Início', icone: '🏠', rota: '/profissional/inicio' },
  { id: 'agenda', rotulo: 'Agenda', icone: '📅', rota: '/profissional/agenda' },
  { id: 'horarios', rotulo: 'Horários', icone: '⏰', rota: '/profissional/horarios' },
  { id: 'consultas', rotulo: 'Consultas', icone: '📋', rota: '/profissional/consultas' },
  { id: 'perfil', rotulo: 'Perfil', icone: '👤', rota: '/profissional/perfil' },
];

export const ITENS_ADMIN: ItemNavegacao[] = [
  { id: 'inicio', rotulo: 'Início', icone: '🏠', rota: '/admin/inicio' },
  { id: 'clinicas', rotulo: 'Clínicas', icone: '🏥', rota: '/admin/clinicas' },
  { id: 'equipe', rotulo: 'Equipe', icone: '👥', rota: '/admin/equipe' },
  { id: 'especialidades', rotulo: 'Especialid.', icone: '📋', rota: '/admin/especialidades' },
];

export function irPara(item: ItemNavegacao) {
  router.replace(item.rota);
}

export function BarraNavegacao({ itens, itemAtivo }: { itens: ItemNavegacao[]; itemAtivo: string }) {
  const tema = useTema();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: tema.cores.borda,
        backgroundColor: '#ffffff',
        paddingTop: 8,
        paddingHorizontal: 8,
        paddingBottom: 8 + insets.bottom,
      }}
    >
      {itens.map((item) => {
        const ativo = item.id === itemAtivo;
        const cor = ativo ? tema.cores.primaria : tema.alto ? tema.cores.textoSuave : tema.cores.placeholder;
        return (
          <Pressable
            key={item.id}
            onPress={() => {
              if (!ativo) irPara(item);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativo }}
            accessibilityLabel={item.rotulo}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              paddingVertical: 6,
              paddingHorizontal: 4,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={[tema.t(18), { opacity: ativo ? 1 : 0.55 }]}>{item.icone}</Text>
            <Text style={tema.t(11, '600', cor)} numberOfLines={1}>
              {item.rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
