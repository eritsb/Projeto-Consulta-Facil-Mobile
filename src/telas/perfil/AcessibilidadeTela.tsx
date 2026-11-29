import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Cartao, Carregando, Tela, Toast } from '../../componentes';
import { usePreferencias } from '../../acessibilidade/PreferenciasContext';
import {
  alturaEscalada,
  fonteEscalada,
  paletaAcessivel,
} from '../../acessibilidade/estilos';
import type { EscalaFonte, Preferencias } from '../../servicos/preferencias';
import { cores, espacos, raios } from '../../tema';
import { fontes } from '../../tema/fontes';

const OPCOES_FONTE: { valor: EscalaFonte; rotulo: string; exemplo: string }[] = [
  { valor: 'normal', rotulo: 'Normal', exemplo: 'Aa' },
  { valor: 'grande', rotulo: 'Grande', exemplo: 'Aa' },
  { valor: 'extra', rotulo: 'Extra grande', exemplo: 'Aa' },
];

export function AcessibilidadeTela() {
  const { preferencias, carregando, atualizarPreferencia } = usePreferencias();
  const [salvando, setSalvando] = useState<keyof Preferencias | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const estilos = useMemo(() => criarEstilos(preferencias), [preferencias]);
  const paleta = paletaAcessivel(preferencias);

  async function alterar<K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) {
    setErro(null);
    setSalvando(chave);

    try {
      await atualizarPreferencia(chave, valor);
    } catch {
      setErro('Não foi possível salvar a preferência. Tente novamente.');
    } finally {
      setSalvando(null);
    }
  }

  if (carregando) {
    return (
      <Tela titulo="Acessibilidade" aoVoltar={() => router.back()}>
        <Carregando mensagem="Carregando suas preferências..." />
      </Tela>
    );
  }

  return (
    <Tela
      titulo="Acessibilidade"
      subtitulo="Ajuste a leitura do app do seu jeito."
      aoVoltar={() => router.back()}
    >
      {erro ? <Toast mensagem={erro} tom="erro" aoFechar={() => setErro(null)} /> : null}

      <Cartao>
        <Text style={estilos.secaoTitulo} accessibilityRole="header">
          Tamanho do texto
        </Text>
        <Text style={estilos.descricao}>
          Escolha o tamanho mais confortável para ler as telas de agendamentos e perfil.
        </Text>

        <View style={estilos.opcoes} accessibilityRole="radiogroup">
          {OPCOES_FONTE.map((opcao) => {
            const selecionada = preferencias.escalaFonte === opcao.valor;

            return (
              <Pressable
                key={opcao.valor}
                onPress={() => alterar('escalaFonte', opcao.valor)}
                disabled={salvando !== null}
                accessibilityRole="radio"
                accessibilityLabel={`Tamanho ${opcao.rotulo}`}
                accessibilityState={{ checked: selecionada, disabled: salvando !== null }}
                style={({ pressed }) => [
                  estilos.opcaoFonte,
                  selecionada ? estilos.opcaoFonteSelecionada : null,
                  pressed ? estilos.pressionado : null,
                ]}
              >
                <Text
                  style={[
                    estilos.exemploFonte,
                    { fontSize: opcao.valor === 'extra' ? 30 : opcao.valor === 'grande' ? 24 : 20 },
                    selecionada ? estilos.textoSelecionado : null,
                  ]}
                >
                  {opcao.exemplo}
                </Text>
                <Text
                  style={[
                    estilos.rotuloFonte,
                    selecionada ? estilos.textoSelecionado : null,
                  ]}
                >
                  {selecionada ? `✓ ${opcao.rotulo}` : opcao.rotulo}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Cartao>

      <Cartao>
        <View style={estilos.linhaOpcao}>
          <View style={estilos.textosOpcao}>
            <Text style={estilos.secaoTitulo}>Alto contraste</Text>
            <Text style={estilos.descricao}>
              Usa textos e bordas mais fortes para facilitar a leitura.
            </Text>
          </View>
          <Switch
            value={preferencias.altoContraste}
            onValueChange={(valor) => alterar('altoContraste', valor)}
            accessibilityLabel="Alto contraste"
            accessibilityState={{ checked: preferencias.altoContraste }}
            trackColor={{ false: cores.bordaForte, true: paleta.destaque }}
            thumbColor={cores.superficie}
            disabled={salvando !== null}
          />
        </View>
      </Cartao>

      <Cartao>
        <View style={estilos.linhaOpcao}>
          <View style={estilos.textosOpcao}>
            <Text style={estilos.secaoTitulo}>Lembretes</Text>
            <Text style={estilos.descricao}>
              Guarda sua escolha para receber lembretes das consultas quando as notificações
              estiverem disponíveis.
            </Text>
          </View>
          <Switch
            value={preferencias.lembretes}
            onValueChange={(valor) => alterar('lembretes', valor)}
            accessibilityLabel="Lembretes de consulta"
            accessibilityState={{ checked: preferencias.lembretes }}
            trackColor={{ false: cores.bordaForte, true: paleta.destaque }}
            thumbColor={cores.superficie}
            disabled={salvando !== null}
          />
        </View>
      </Cartao>

      <Cartao>
        <Text style={estilos.secaoTitulo} accessibilityRole="header">
          Prévia da leitura
        </Text>
        <Text style={estilos.previa}>
          Este é um exemplo de como os textos das telas de agendamentos e perfil serão exibidos.
        </Text>
      </Cartao>

      <Text style={estilos.nota}>
        As preferências são salvas automaticamente e continuam valendo ao reabrir o app. Elas são
        aplicadas às telas de agendamentos e perfil; a aplicação no restante do app está em
        alinhamento com o time responsável.
      </Text>
    </Tela>
  );
}

function criarEstilos(preferencias: Preferencias) {
  const paleta = paletaAcessivel(preferencias);

  return StyleSheet.create({
    secaoTitulo: {
      fontSize: fonteEscalada(fontes.tamanho.lg, preferencias),
      lineHeight: alturaEscalada(fontes.altura.lg, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    descricao: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.md, preferencias),
      color: paleta.textoSecundario,
    },
    opcoes: {
      flexDirection: 'row',
      gap: espacos.sm,
      marginTop: espacos.xs,
    },
    opcaoFonte: {
      flex: 1,
      minHeight: 88,
      borderRadius: raios.md,
      borderWidth: paleta.espessuraBorda,
      borderColor: paleta.bordaForte,
      backgroundColor: paleta.fundoSuave,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: espacos.sm,
      gap: espacos.xs,
    },
    opcaoFonteSelecionada: {
      backgroundColor: paleta.destaqueFundo,
      borderColor: paleta.destaque,
    },
    exemploFonte: {
      fontWeight: fontes.peso.extra,
      color: paleta.texto,
    },
    rotuloFonte: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.textoSecundario,
      textAlign: 'center',
    },
    textoSelecionado: {
      color: paleta.destaqueTexto,
    },
    linhaOpcao: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: espacos.md,
    },
    textosOpcao: {
      flex: 1,
      gap: espacos.xs,
    },
    previa: {
      fontSize: fonteEscalada(fontes.tamanho.md, preferencias),
      lineHeight: alturaEscalada(fontes.altura.md, preferencias),
      color: paleta.texto,
    },
    nota: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      lineHeight: alturaEscalada(fontes.altura.sm, preferencias),
      color: paleta.textoSecundario,
    },
    pressionado: {
      opacity: 0.85,
    },
  });
}
