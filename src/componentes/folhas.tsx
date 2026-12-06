// Janelas que sobem de baixo (FolhaConfirmacao, painéis do perfil, formulários) e o aviso do topo.

import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { estilos, sombra, useEstilos, useTema } from '../tema/TemaContext';
import { Botao } from './basicos';

// ---------- Folha genérica ----------

export function Folha({
  aberta,
  aoFechar,
  titulo,
  subtitulo,
  mostrarFechar = true,
  bloqueada = false,
  children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo?: string;
  subtitulo?: string;
  mostrarFechar?: boolean;
  bloqueada?: boolean;
  children: ReactNode;
}) {
  const s = useEstilos(criarEstilos);
  const insets = useSafeAreaInsets();
  const fechar = () => {
    if (!bloqueada) aoFechar();
  };

  return (
    <Modal visible={aberta} transparent animationType="slide" onRequestClose={fechar} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={s.fundo}>
          <Pressable style={{ flex: 1 }} onPress={fechar} accessibilityRole="button" accessibilityLabel="Fechar" />
          <View style={[s.folha, { paddingBottom: 24 + insets.bottom }]} accessibilityViewIsModal>
            <View style={s.alca} />
            {titulo ? (
              <View style={s.cabecalho}>
                <View style={{ flex: 1 }}>
                  <Text style={s.titulo} accessibilityRole="header">
                    {titulo}
                  </Text>
                  {subtitulo ? <Text style={s.subtitulo}>{subtitulo}</Text> : null}
                </View>
                {mostrarFechar ? (
                  <Pressable
                    onPress={fechar}
                    style={s.fechar}
                    accessibilityRole="button"
                    accessibilityLabel="Fechar"
                    hitSlop={8}
                  >
                    <Text style={s.fecharTexto}>×</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- Confirmação ("perigo" deixa o botão principal vermelho) ----------

export function FolhaConfirmacao({
  aberta,
  titulo,
  texto,
  rotuloConfirmar,
  perigo,
  enviando,
  aoConfirmar,
  aoCancelar,
}: {
  aberta: boolean;
  titulo: string;
  texto: string;
  rotuloConfirmar: string;
  perigo?: boolean;
  enviando?: boolean;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  const s = useEstilos(criarEstilos);
  return (
    <Folha aberta={aberta} aoFechar={aoCancelar} mostrarFechar={false} bloqueada={enviando}>
      <Text style={[s.titulo, { textAlign: 'center' }]} accessibilityRole="header">
        {titulo}
      </Text>
      <Text style={s.texto}>{texto}</Text>
      <Botao
        texto={enviando ? 'Aguarde...' : rotuloConfirmar}
        variante={perigo ? 'perigo' : 'principal'}
        aoPressionar={aoConfirmar}
        desabilitado={enviando}
      />
      <Botao texto="Cancelar" variante="secundario" aoPressionar={aoCancelar} desabilitado={enviando} estilo={{ marginTop: 12 }} />
    </Folha>
  );
}

// ---------- Aviso rápido no topo da tela (tipo: 'sucesso' ou 'erro') ----------

export type Aviso = { tipo: 'sucesso' | 'erro'; titulo: string; texto: string } | null;

export function AvisoToast({ aviso, aoFechar, duracao = 4000 }: { aviso: Aviso; aoFechar: () => void; duracao?: number }) {
  const tema = useTema();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!aviso) return;
    const tempo = setTimeout(aoFechar, duracao);
    return () => clearTimeout(tempo);
  }, [aviso, aoFechar, duracao]);

  if (!aviso) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        top: insets.top + 12,
        left: 16,
        right: 16,
        zIndex: 100,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 18,
        backgroundColor: tema.cores.titulo,
        ...sombra(0.3, 24, 8),
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: aviso.tipo === 'erro' ? '#ef4444' : '#16c55e',
        }}
      >
        <Text style={tema.t(15, '700', '#ffffff')}>{aviso.tipo === 'erro' ? '!' : '✓'}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={tema.t(14, '700', '#ffffff')}>{aviso.titulo}</Text>
        <Text style={tema.t(12, '400', '#cbd5e1')}>{aviso.texto}</Text>
      </View>
      <Pressable onPress={aoFechar} accessibilityRole="button" accessibilityLabel="Fechar aviso" hitSlop={12}>
        <Text style={tema.t(14, '400', '#94a3b8')}>✕</Text>
      </Pressable>
    </View>
  );
}

const criarEstilos = estilos((tema) => ({
  fundo: { flex: 1, backgroundColor: 'rgba(27, 35, 51, 0.45)' },
  folha: {
    maxHeight: '88%',
    paddingTop: 12,
    paddingHorizontal: 24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#ffffff',
  },
  alca: { width: 40, height: 4, borderRadius: 999, backgroundColor: tema.cores.borda, alignSelf: 'center', marginBottom: 20 },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  titulo: tema.t(18, '700', tema.cores.titulo),
  subtitulo: { ...tema.t(14, '400', tema.cores.textoSuave), marginTop: 4 },
  texto: { ...tema.t(14, '400', tema.cores.textoSuave, 1.5), textAlign: 'center', marginTop: 10, marginBottom: 24 },
  fechar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: tema.cores.fundoBotaoVoltar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fecharTexto: { ...tema.t(22, '400', tema.cores.textoSuave), lineHeight: 24 * tema.escala },
}));
