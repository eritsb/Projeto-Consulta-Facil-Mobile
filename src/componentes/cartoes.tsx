// Cartões do paciente: ação da tela inicial, atendimento e especialidade.

import { Pressable, Text, View } from 'react-native';

import { estilos, useEstilos, useTema } from '../tema/TemaContext';

// "destaque" deixa o cartão com fundo azul (usado na ação principal)
export function CartaoAcao({
  icone,
  titulo,
  descricao,
  destaque,
  aoPressionar,
}: {
  icone: string;
  titulo: string;
  descricao: string;
  destaque?: boolean;
  aoPressionar?: () => void;
}) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  return (
    <Pressable
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${descricao}`}
      style={({ pressed }) => [s.acao, destaque && s.acaoDestaque, pressed && { opacity: 0.85 }]}
    >
      <View style={[s.acaoIcone, destaque && { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
        <Text style={tema.t(20)}>{icone}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={tema.t(15, '700', destaque ? '#ffffff' : tema.cores.titulo)}>{titulo}</Text>
        <Text style={tema.t(13, '400', destaque ? 'rgba(255,255,255,0.85)' : tema.cores.textoSuave, 1.35)}>{descricao}</Text>
      </View>
      <Text style={tema.t(22, '400', destaque ? '#ffffff' : tema.cores.placeholder)}>›</Text>
    </Pressable>
  );
}

export function CartaoAtendimento({
  icone,
  nome,
  especialidade,
  clinica,
  data,
  hora,
  status,
  aoPressionar,
}: {
  icone: string;
  nome: string;
  especialidade: string;
  clinica: string;
  data: string;
  hora: string;
  status: string;
  aoPressionar: () => void;
}) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  return (
    <View style={s.atendimento}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={s.acaoIcone}>
          <Text style={tema.t(20)}>{icone}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[tema.t(15, '700', tema.cores.titulo), { flex: 1 }]}>{nome}</Text>
            <View style={s.status}>
              <Text style={tema.t(12, '600', tema.cores.sucesso)}>{status}</Text>
            </View>
          </View>
          <Text style={[tema.t(13, '400', tema.cores.textoSuave), { marginTop: 2 }]}>
            {especialidade}
            {clinica ? ` · ${clinica}` : ''}
          </Text>
        </View>
      </View>

      <View style={s.quando}>
        <Text style={tema.t(13, '400', tema.cores.texto)}>📅 {data}</Text>
        <Text style={tema.t(13, '400', tema.cores.texto)}>🕒 {hora}</Text>
      </View>

      <Pressable
        onPress={aoPressionar}
        accessibilityRole="button"
        accessibilityLabel={`Ver detalhes da consulta com ${nome}`}
        hitSlop={12}
        style={{ marginTop: 12, alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center' }}
      >
        <Text style={tema.t(13, '600', tema.cores.primaria)}>Ver detalhes →</Text>
      </Pressable>
    </View>
  );
}

export function CartaoEspecialidade({ icone, nome, aoPressionar }: { icone: string; nome: string; aoPressionar: () => void }) {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  return (
    <Pressable
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={`Agendar ${nome}`}
      style={({ pressed }) => [s.especialidade, pressed && { opacity: 0.8 }]}
    >
      <Text style={tema.t(22)}>{icone}</Text>
      <Text style={[tema.t(12, '600', tema.cores.texto), { textAlign: 'center' }]} numberOfLines={2}>
        {nome}
      </Text>
    </Pressable>
  );
}

const criarEstilos = estilos((tema) => ({
  acao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 20,
    backgroundColor: '#ffffff',
  },
  acaoDestaque: { backgroundColor: tema.cores.primaria, borderColor: tema.cores.primaria },
  acaoIcone: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: tema.cores.primariaClara,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atendimento: {
    padding: 16,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 20,
    backgroundColor: '#ffffff',
  },
  status: { backgroundColor: tema.cores.fundoSucesso, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  quando: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: tema.cores.borda,
  },
  especialidade: {
    flex: 1,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 18,
    backgroundColor: '#ffffff',
  },
}));
