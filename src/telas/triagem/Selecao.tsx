import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cores, espacos, raios } from '../../tema';
import { fontes } from '../../tema/fontes';
import { OPCOES_INTENSIDADE } from './opcoes';

type SelecaoOpcoesProps = {
  opcoes: readonly string[];
  selecionadas: string[];
  multipla?: boolean;
  rotuloGrupo: string;
  aoSelecionar: (valor: string) => void;
};

export function SelecaoOpcoes({
  opcoes,
  selecionadas,
  multipla = false,
  rotuloGrupo,
  aoSelecionar,
}: SelecaoOpcoesProps) {
  return (
    <View style={estilos.lista} accessibilityLabel={rotuloGrupo}>
      {opcoes.map((opcao) => {
        const ativa = selecionadas.includes(opcao);

        return (
          <Pressable
            key={opcao}
            onPress={() => aoSelecionar(opcao)}
            accessibilityRole={multipla ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: ativa }}
            accessibilityLabel={opcao}
            style={({ pressed }) => [
              estilos.opcao,
              ativa ? estilos.opcaoAtiva : null,
              pressed ? estilos.pressionada : null,
            ]}
          >
            <View style={[estilos.marcador, ativa ? estilos.marcadorAtivo : null]}>
              <Text style={[estilos.marcadorTexto, ativa ? estilos.marcadorTextoAtivo : null]}>
                {ativa ? '✓' : ''}
              </Text>
            </View>
            <Text style={[estilos.rotulo, ativa ? estilos.rotuloAtivo : null]}>{opcao}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type SelecaoIntensidadeProps = {
  valor: number | null;
  aoSelecionar: (valor: number) => void;
};

export function SelecaoIntensidade({ valor, aoSelecionar }: SelecaoIntensidadeProps) {
  return (
    <View style={estilos.lista} accessibilityLabel="Intensidade de 1 a 5">
      {OPCOES_INTENSIDADE.map((opcao) => {
        const ativa = valor === opcao.valor;

        return (
          <Pressable
            key={opcao.valor}
            onPress={() => aoSelecionar(opcao.valor)}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativa }}
            accessibilityLabel={`${opcao.valor} de 5, ${opcao.descricao}`}
            style={({ pressed }) => [
              estilos.opcao,
              ativa ? estilos.opcaoAtiva : null,
              pressed ? estilos.pressionada : null,
            ]}
          >
            <View style={[estilos.numero, ativa ? estilos.numeroAtivo : null]}>
              <Text style={[estilos.numeroTexto, ativa ? estilos.numeroTextoAtivo : null]}>
                {opcao.valor}
              </Text>
            </View>
            <Text style={[estilos.rotulo, ativa ? estilos.rotuloAtivo : null]}>
              {opcao.descricao}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: {
    gap: espacos.sm,
  },
  opcao: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacos.md,
    paddingHorizontal: espacos.md,
    paddingVertical: espacos.sm,
    borderRadius: raios.md,
    borderWidth: 1,
    borderColor: cores.bordaForte,
    backgroundColor: cores.superficie,
  },
  opcaoAtiva: {
    borderWidth: 2,
    borderColor: cores.primaria,
    backgroundColor: cores.primariaClara,
  },
  pressionada: {
    opacity: 0.85,
  },
  marcador: {
    width: 26,
    height: 26,
    borderRadius: raios.pill,
    borderWidth: 2,
    borderColor: cores.bordaForte,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.superficie,
  },
  marcadorAtivo: {
    borderColor: cores.primaria,
    backgroundColor: cores.primaria,
  },
  marcadorTexto: {
    fontSize: fontes.tamanho.sm,
    fontWeight: fontes.peso.extra,
    color: 'transparent',
  },
  marcadorTextoAtivo: {
    color: cores.superficie,
  },
  numero: {
    width: 32,
    height: 32,
    borderRadius: raios.pill,
    borderWidth: 1,
    borderColor: cores.bordaForte,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cores.fundoSuave,
  },
  numeroAtivo: {
    borderColor: cores.primaria,
    backgroundColor: cores.primaria,
  },
  numeroTexto: {
    fontSize: fontes.tamanho.md,
    fontWeight: fontes.peso.forte,
    color: cores.primariaEscura,
  },
  numeroTextoAtivo: {
    color: cores.superficie,
  },
  rotulo: {
    flex: 1,
    fontSize: fontes.tamanho.md,
    lineHeight: fontes.altura.md,
    color: cores.texto,
  },
  rotuloAtivo: {
    fontWeight: fontes.peso.forte,
    color: cores.primariaEscura,
  },
});
