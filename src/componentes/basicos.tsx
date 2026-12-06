// Componentes pequenos usados em várias telas (equivalem aos de src/componentes da versão web).

import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { estilos, useEstilos, useTema, type Tema } from '../tema/TemaContext';

// ---------- Logo ----------

// "tamanho" é a largura em px (a imagem é quadrada).
// decorativa: quando o nome do app já aparece em texto ao lado, o leitor de tela não precisa repeti-lo.
export function Logo({ tamanho = 48, decorativa = false, estilo }: { tamanho?: number; decorativa?: boolean; estilo?: StyleProp<ViewStyle> }) {
  return (
    <View style={estilo} accessible={!decorativa} accessibilityRole="image" accessibilityLabel={decorativa ? undefined : 'Consulta Fácil'}>
      <Image
        source={require('../../assets/images/logo.png')}
        style={{ width: tamanho, height: tamanho }}
        resizeMode="contain"
      />
    </View>
  );
}

// ---------- Setas desenhadas (sem depender de SVG) ----------

export function Seta({ direcao = 'esquerda', cor, tamanho = 10, espessura = 2 }: { direcao?: 'esquerda' | 'direita'; cor: string; tamanho?: number; espessura?: number }) {
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderLeftWidth: espessura,
        borderBottomWidth: espessura,
        borderColor: cor,
        transform: [{ rotate: direcao === 'esquerda' ? '45deg' : '-135deg' }],
        marginLeft: direcao === 'esquerda' ? tamanho / 3 : -tamanho / 3,
      }}
    />
  );
}

// ---------- Botão voltar (círculo cinza com seta) ----------

export function BotaoVoltar({ aoPressionar, rotulo = 'Voltar', tamanho = 40, fundo }: { aoPressionar: () => void; rotulo?: string; tamanho?: number; fundo?: string }) {
  const { cores } = useTema();
  return (
    <Pressable
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      hitSlop={Math.max(0, (44 - tamanho) / 2)}
      style={({ pressed }) => [
        {
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho / 2,
          backgroundColor: fundo ?? cores.fundoBotaoVoltar,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Seta cor={cores.titulo} tamanho={tamanho * 0.25} />
    </Pressable>
  );
}

// ---------- Botões ----------

type VarianteBotao = 'principal' | 'secundario' | 'perigo' | 'contorno';

export function Botao({
  texto,
  aoPressionar,
  variante = 'principal',
  desabilitado,
  estilo,
  altura = 56,
  raio = 20,
  rotuloAcessivel,
}: {
  texto: string;
  aoPressionar?: () => void;
  variante?: VarianteBotao;
  desabilitado?: boolean;
  estilo?: StyleProp<ViewStyle>;
  altura?: number;
  raio?: number;
  rotuloAcessivel?: string;
}) {
  const tema = useTema();
  const { cores } = tema;
  const fundo =
    variante === 'principal' ? cores.primaria : variante === 'perigo' ? '#ff2d3a' : variante === 'contorno' ? 'transparent' : '#ffffff';
  const corTexto = variante === 'principal' || variante === 'perigo' ? '#ffffff' : cores.titulo;
  const borda = variante === 'secundario' ? { borderWidth: 2, borderColor: cores.borda } : variante === 'contorno' ? { borderWidth: 1, borderColor: '#e2e8f0' } : null;

  return (
    <Pressable
      onPress={aoPressionar}
      disabled={desabilitado}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? texto}
      accessibilityState={{ disabled: Boolean(desabilitado) }}
      style={({ pressed }) => [
        {
          minHeight: Math.max(44, altura),
          borderRadius: raio,
          backgroundColor: fundo,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
          opacity: desabilitado ? 0.6 : pressed ? 0.85 : 1,
        },
        borda,
        estilo,
      ]}
    >
      <Text style={[tema.t(16, '700', corTexto), { textAlign: 'center' }]}>{texto}</Text>
    </Pressable>
  );
}

// Texto que funciona como link ("Tentar de novo", "Cadastrar")
export function BotaoTexto({ texto, aoPressionar, cor, tamanho = 14, sublinhado = false, rotuloAcessivel }: { texto: string; aoPressionar: () => void; cor?: string; tamanho?: number; sublinhado?: boolean; rotuloAcessivel?: string }) {
  const tema = useTema();
  return (
    <Pressable onPress={aoPressionar} accessibilityRole="button" accessibilityLabel={rotuloAcessivel ?? texto} hitSlop={10}>
      {({ pressed }) => (
        <Text style={[tema.t(tamanho, '700', cor ?? tema.cores.primaria), sublinhado && { textDecorationLine: 'underline' }, pressed && { opacity: 0.6 }]}>
          {texto}
        </Text>
      )}
    </Pressable>
  );
}

// ---------- Selo de status ----------

export function Selo({ texto, cor, fundo, tamanho = 12 }: { texto: string; cor: string; fundo: string; tamanho?: number }) {
  const tema = useTema();
  return (
    <View style={{ backgroundColor: fundo, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, flexShrink: 0 }}>
      <Text style={tema.t(tamanho, '600', cor)}>{texto}</Text>
    </View>
  );
}

// Cores das situações da consulta (aguardando, confirmada, realizada, cancelada)
export function coresDaSituacao(classe: string, tema: Tema) {
  switch (classe) {
    case 'confirmada':
      return { cor: tema.cores.sucesso, fundo: tema.cores.fundoSucesso, ponto: tema.cores.sucesso, barra: '#22c55e' };
    case 'aguardando':
      return { cor: '#b45309', fundo: '#fef3c7', ponto: '#f59e0b', barra: '#fbbf24' };
    case 'cancelada':
      return { cor: '#dc2626', fundo: '#fee2e2', ponto: '#dc2626', barra: '#ef4444' };
    default:
      return { cor: tema.cores.textoSuave, fundo: tema.cores.fundoBotaoVoltar, ponto: tema.cores.subtitulo, barra: tema.cores.subtitulo };
  }
}

// ---------- Linha de informação (ícone, rótulo e valor) ----------

export function LinhaInfo({ icone, rotulo, valor, ultima }: { icone: string; rotulo: string; valor: string; ultima?: boolean }) {
  const s = useEstilos(estilosLinhaInfo);
  return (
    <View style={[s.linha, ultima && { borderBottomWidth: 0 }]} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
      <Text style={s.icone}>{icone}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.rotulo}>{rotulo}</Text>
        <Text style={s.valor}>{valor}</Text>
      </View>
    </View>
  );
}

const estilosLinhaInfo = estilos((tema) => ({
  linha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: tema.cores.borda,
  },
  icone: { ...tema.t(17), width: 22, textAlign: 'center' },
  rotulo: tema.t(12, '400', tema.cores.textoSuave),
  valor: { ...tema.t(14, '600', tema.cores.titulo), marginTop: 2 },
}));

// ---------- Mensagens de estado ----------

export function TextoEstado({ children, erro, estilo }: { children: React.ReactNode; erro?: boolean; estilo?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <View style={[{ paddingVertical: 8 }, estilo]} accessibilityRole={erro ? 'alert' : undefined}>
      <Text style={tema.t(14, '400', erro ? '#b91c1c' : tema.cores.textoSuave, 1.5)}>{children}</Text>
    </View>
  );
}

export const estilosGlobais = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center' },
});
