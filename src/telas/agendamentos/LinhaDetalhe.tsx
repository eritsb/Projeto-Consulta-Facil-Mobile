import { StyleSheet, Text, View } from 'react-native';

import type { Preferencias } from '../../servicos/preferencias';
import { alturaEscalada, fonteEscalada, paletaAcessivel } from '../../acessibilidade/estilos';
import { fontes } from '../../tema/fontes';

type Props = {
  rotulo: string;
  valor: string;
  preferencias: Preferencias;
};

export function LinhaDetalhe({ rotulo, valor, preferencias }: Props) {
  const paleta = paletaAcessivel(preferencias);

  return (
    <View
      style={[
        estilos.linha,
        { borderBottomColor: paleta.borda, borderBottomWidth: paleta.espessuraBorda },
      ]}
    >
      <Text
        style={[
          estilos.rotulo,
          {
            color: paleta.textoSecundario,
            fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
            lineHeight: alturaEscalada(fontes.altura.xs, preferencias),
          },
        ]}
      >
        {rotulo}
      </Text>
      <Text
        style={[
          estilos.valor,
          {
            color: paleta.texto,
            fontSize: fonteEscalada(fontes.tamanho.md, preferencias),
            lineHeight: alturaEscalada(fontes.altura.md, preferencias),
          },
        ]}
      >
        {valor}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: {
    gap: 2,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  rotulo: {
    fontWeight: fontes.peso.forte,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  valor: {
    fontWeight: fontes.peso.medio,
  },
});
