// Campos de formulário: texto, data (DD/MM/AAAA) e seleção (substitui o <select> da web).

import { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View, type KeyboardTypeOptions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { formatarDataDigitada } from '../servicos/formatos';
import { estilos, useEstilos, useTema } from '../tema/TemaContext';
import { Folha } from './folhas';

// Aparência dos campos de cada área (a web usa medidas diferentes em cada tela)
export type AparenciaCampo = {
  altura?: number;
  raio?: number;
  tamanhoRotulo?: number;
  pesoRotulo?: '400' | '500' | '600' | '700';
  corRotulo?: string;
  borda?: number;
  fundo?: string;
};

type PropsCampo = {
  rotulo: string;
  valor: string;
  aoMudar: (texto: string) => void;
  placeholder?: string;
  senha?: boolean;
  teclado?: KeyboardTypeOptions;
  autoCompletar?: TextInputProps['autoComplete'];
  maiusculas?: TextInputProps['autoCapitalize'];
  erro?: string;
  dica?: string;
  multilinha?: number;
  limite?: number;
  aparencia?: AparenciaCampo;
  estilo?: StyleProp<ViewStyle>;
  aoEnviar?: () => void;
  editavel?: boolean;
};

export function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  placeholder,
  senha,
  teclado,
  autoCompletar,
  maiusculas,
  erro,
  dica,
  multilinha,
  limite,
  aparencia = {},
  estilo,
  aoEnviar,
  editavel = true,
}: PropsCampo) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const [focado, setFocado] = useState(false);
  const altura = aparencia.altura ?? 54;

  return (
    <View style={[s.campo, estilo]}>
      <Text style={tema.t(aparencia.tamanhoRotulo ?? 14, aparencia.pesoRotulo ?? '500', aparencia.corRotulo ?? tema.cores.texto)}>
        {rotulo}
      </Text>
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={placeholder}
        placeholderTextColor={tema.cores.placeholder}
        secureTextEntry={senha}
        keyboardType={teclado}
        autoComplete={autoCompletar}
        autoCapitalize={maiusculas ?? (teclado === 'email-address' || senha ? 'none' : 'sentences')}
        autoCorrect={false}
        multiline={Boolean(multilinha)}
        numberOfLines={multilinha}
        maxLength={limite}
        editable={editavel}
        onFocus={() => setFocado(true)}
        onBlur={() => setFocado(false)}
        onSubmitEditing={aoEnviar}
        accessibilityLabel={rotulo}
        accessibilityHint={erro}
        style={[
          s.entrada,
          {
            minHeight: multilinha ? multilinha * 22 * tema.escala + 28 : altura,
            borderRadius: aparencia.raio ?? 16,
            borderWidth: aparencia.borda ?? 1,
            backgroundColor: editavel ? (aparencia.fundo ?? '#ffffff') : '#f8fafc',
            borderColor: erro ? '#d92d3f' : focado ? tema.cores.primaria : tema.cores.bordaCampo,
            textAlignVertical: multilinha ? 'top' : 'center',
            paddingVertical: multilinha ? 14 : 0,
          },
        ]}
      />
      {dica ? <Text style={tema.t(13, '500', tema.cores.textoSuave)}>{dica}</Text> : null}
      {erro ? (
        <Text style={tema.t(13, '500', '#b3261e')} accessibilityRole="alert">
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

// Data digitada como DD/MM/AAAA (o celular não tem o calendário do <input type="date">)
export function CampoData(props: Omit<PropsCampo, 'teclado' | 'placeholder'>) {
  return (
    <CampoTexto
      {...props}
      placeholder="DD/MM/AAAA"
      teclado="number-pad"
      limite={10}
      aoMudar={(texto) => props.aoMudar(formatarDataDigitada(texto))}
    />
  );
}

// ---------- Seleção ----------

export type Opcao = { valor: string; rotulo: string };

export function Seletor({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  placeholder = 'Selecionar...',
  erro,
  dica,
  desabilitado,
  aparencia = {},
  estilo,
  esconderRotulo,
}: {
  rotulo: string;
  valor: string;
  opcoes: Opcao[];
  aoMudar: (valor: string) => void;
  placeholder?: string;
  erro?: string;
  dica?: string;
  desabilitado?: boolean;
  aparencia?: AparenciaCampo;
  estilo?: StyleProp<ViewStyle>;
  esconderRotulo?: boolean;
}) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const [aberto, setAberto] = useState(false);
  const escolhida = opcoes.find((o) => o.valor === valor);

  return (
    <View style={[s.campo, estilo]}>
      {!esconderRotulo ? (
        <Text style={tema.t(aparencia.tamanhoRotulo ?? 14, aparencia.pesoRotulo ?? '500', aparencia.corRotulo ?? tema.cores.texto)}>
          {rotulo}
        </Text>
      ) : null}
      <Pressable
        onPress={() => setAberto(true)}
        disabled={desabilitado}
        accessibilityRole="button"
        accessibilityLabel={`${rotulo}: ${escolhida?.rotulo ?? placeholder}`}
        accessibilityHint="Toque para escolher"
        accessibilityState={{ disabled: Boolean(desabilitado) }}
        style={({ pressed }) => [
          s.entrada,
          s.seletor,
          {
            minHeight: aparencia.altura ?? 52,
            borderRadius: aparencia.raio ?? 16,
            borderWidth: aparencia.borda ?? 1.5,
            borderColor: erro ? '#d92d3f' : tema.cores.bordaCampo,
            backgroundColor: desabilitado ? '#f8fafc' : (aparencia.fundo ?? '#ffffff'),
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Text
          style={[tema.t(15, '400', escolhida ? (desabilitado ? tema.cores.textoSuave : tema.cores.titulo) : tema.cores.placeholder), { flex: 1 }]}
          numberOfLines={1}
        >
          {escolhida?.rotulo ?? placeholder}
        </Text>
        <Text style={tema.t(12, '700', tema.cores.subtitulo)}>▾</Text>
      </Pressable>
      {dica ? <Text style={tema.t(13, '500', tema.cores.textoSuave)}>{dica}</Text> : null}
      {erro ? (
        <Text style={tema.t(13, '500', '#b3261e')} accessibilityRole="alert">
          {erro}
        </Text>
      ) : null}

      <Folha aberta={aberto} aoFechar={() => setAberto(false)} titulo={rotulo}>
        <View style={{ gap: 6 }}>
          {opcoes.map((opcao) => {
            const ativa = opcao.valor === valor;
            return (
              <Pressable
                key={opcao.valor}
                onPress={() => {
                  aoMudar(opcao.valor);
                  setAberto(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: ativa }}
                style={({ pressed }) => [s.opcao, ativa && s.opcaoAtiva, pressed && { opacity: 0.7 }]}
              >
                <Text style={[tema.t(15, ativa ? '700' : '500', ativa ? tema.cores.primaria : tema.cores.titulo), { flex: 1 }]}>
                  {opcao.rotulo}
                </Text>
                {ativa ? <Text style={tema.t(15, '700', tema.cores.primaria)}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </Folha>
    </View>
  );
}

// ---------- Interruptor (substitui o checkbox) ----------

export function Interruptor({
  titulo,
  descricao,
  valor,
  aoMudar,
}: {
  titulo: string;
  descricao?: string;
  valor: boolean;
  aoMudar: (valor: boolean) => void;
}) {
  const tema = useTema();
  return (
    <Pressable
      onPress={() => aoMudar(!valor)}
      accessibilityRole="switch"
      accessibilityState={{ checked: valor }}
      accessibilityLabel={titulo}
      accessibilityHint={descricao}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: tema.alto ? tema.cores.borda : '#e5edf3',
        borderRadius: 12,
      }}
    >
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={tema.t(12, '700', tema.alto ? tema.cores.titulo : '#22324c')}>{titulo}</Text>
        {descricao ? <Text style={tema.t(11, '400', tema.alto ? tema.cores.textoSuave : '#8797ad', 1.4)}>{descricao}</Text> : null}
      </View>
      <Switch
        value={valor}
        onValueChange={aoMudar}
        trackColor={{ true: tema.cores.primaria, false: '#cbd5e1' }}
        thumbColor="#ffffff"
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

const criarEstilos = estilos((tema) => ({
  campo: { gap: 8 },
  entrada: {
    paddingHorizontal: 16,
    ...tema.t(15, '400', tema.cores.titulo),
  },
  seletor: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  opcao: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.cores.borda,
  },
  opcaoAtiva: { borderColor: tema.cores.primaria, backgroundColor: tema.cores.primariaClara },
}));
