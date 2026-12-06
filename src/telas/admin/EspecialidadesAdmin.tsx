// Especialidades do administrador: lista e cadastro/edição.

import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Botao } from '../../componentes/basicos';
import { CampoTexto, Seletor } from '../../componentes/campos';
import { AvisoToast, type Aviso } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_ADMIN, Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { useAuth } from '../../contexto/AuthContext';
import { carregarEspecialidades, salvarEspecialidade, TAMANHO_MAXIMO_NOME, type Especialidade, type FormularioEspecialidade } from '../../servicos/especialidades';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';
import { APARENCIA_ADMIN, BotaoNovo, TopoGestao, useVoltarFecha } from './ClinicasAdmin';

const FORMULARIO_VAZIO: FormularioEspecialidade = { id: null, nome: '', descricao: '', ativo: true };

// Ativas primeiro, cada grupo em ordem alfabética
function ordenar(lista: Especialidade[]) {
  return [...lista].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function EspecialidadesAdminTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario } = useAuth();
  const token = usuario?.token ?? null;

  const [lista, setLista] = useState<Especialidade[]>([]);
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'ok'>('carregando');
  const [aviso, setAviso] = useState<Aviso>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);
  const [formulario, setFormulario] = useState<FormularioEspecialidade | null>(null);
  const [erroNome, setErroNome] = useState('');
  const [erroEnvio, setErroEnvio] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setEstado('carregando');
    try {
      setLista(ordenar(await carregarEspecialidades(token)));
      setEstado('ok');
    } catch {
      setEstado('erro');
    }
  }, [token]);
  useCarregarAoAbrir(carregar);

  const fecharFormulario = useCallback(() => {
    if (!salvando) setFormulario(null);
  }, [salvando]);
  useVoltarFecha(formulario !== null, fecharFormulario);

  function abrir(item?: Especialidade) {
    setFormulario(item ? { id: item.id, nome: item.nome, descricao: item.descricao, ativo: item.ativo } : { ...FORMULARIO_VAZIO });
    setErroNome('');
    setErroEnvio('');
  }

  async function enviarFormulario() {
    if (!formulario) return;
    let erro = '';
    if (formulario.nome.trim().length < 2) erro = 'Informe o nome da especialidade.';
    const repetido = lista.some((e) => e.id !== formulario.id && e.nome.toLowerCase() === formulario.nome.trim().toLowerCase());
    if (repetido) erro = 'Já existe uma especialidade com esse nome.';
    setErroNome(erro);
    if (erro) return;

    const editando = formulario.id != null;
    const original = lista.find((e) => e.id === formulario.id);
    setSalvando(true);
    setErroEnvio('');
    try {
      await salvarEspecialidade(formulario, token);
      const atualizada = await carregarEspecialidades(token);
      setLista(ordenar(atualizada));
      setFormulario(null);
      // Só dizemos que o status mudou se o servidor realmente aplicou
      if (editando && original && original.ativo !== formulario.ativo) {
        const atual = atualizada.find((e) => e.id === formulario.id);
        if (!atual || atual.ativo !== formulario.ativo) {
          setAviso({ tipo: 'erro', titulo: 'Dados salvos, mas o status não mudou', texto: 'O servidor não aplicou a mudança de Ativo/Inativo.' });
          return;
        }
      }
      setAviso({ tipo: 'sucesso', titulo: editando ? 'Especialidade atualizada' : 'Especialidade cadastrada', texto: `${formulario.nome.trim()} foi salva com sucesso.` });
    } catch (e) {
      setErroEnvio(e instanceof Error ? e.message : 'Não foi possível salvar a especialidade.');
    } finally {
      setSalvando(false);
    }
  }

  if (formulario) {
    const editando = formulario.id != null;
    return (
      <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
        <TopoGestao titulo={editando ? 'Editar Especialidade' : 'Cadastrar Especialidade'} aoVoltar={fecharFormulario} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled">
          <CampoTexto
            rotulo="Nome da especialidade"
            placeholder="Ex: Reumatologia"
            limite={TAMANHO_MAXIMO_NOME}
            valor={formulario.nome}
            aoMudar={(v) => {
              setFormulario((f) => f && { ...f, nome: v });
              setErroNome('');
            }}
            erro={erroNome}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto
            rotulo="Descrição"
            placeholder="Breve descrição da especialidade..."
            multilinha={3}
            valor={formulario.descricao}
            aoMudar={(v) => setFormulario((f) => f && { ...f, descricao: v })}
            aparencia={{ ...APARENCIA_ADMIN, altura: 96 }}
          />
          <Seletor
            rotulo="Status"
            valor={formulario.ativo ? 'ativo' : 'inativo'}
            opcoes={[
              { valor: 'ativo', rotulo: 'Ativo' },
              { valor: 'inativo', rotulo: 'Inativo' },
            ]}
            aoMudar={(v) => setFormulario((f) => f && { ...f, ativo: v === 'ativo' })}
            dica={formulario.ativo ? undefined : 'Especialidade inativa não aparece para escolha no cadastro de profissionais nem no agendamento dos pacientes.'}
            aparencia={APARENCIA_ADMIN}
          />
          {erroEnvio ? (
            <Text style={tema.t(14, '500', '#b3261e', 1.4)} accessibilityRole="alert">
              {erroEnvio}
            </Text>
          ) : null}
          <Botao texto={salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar especialidade'} aoPressionar={enviarFormulario} desabilitado={salvando} raio={16} />
          <Botao texto="Cancelar" variante="contorno" aoPressionar={fecharFormulario} desabilitado={salvando} raio={16} />
        </ScrollView>
      </Tela>
    );
  }

  return (
    <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
      <TopoGestao titulo="Especialidades" aoVoltar={() => router.replace('/admin/inicio')} />
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 96, gap: 14 }}>
          {estado === 'carregando' ? <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Carregando especialidades...</Text> : null}
          {estado === 'erro' ? (
            <View accessibilityRole="alert" style={{ gap: 6, alignItems: 'flex-start' }}>
              <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Não foi possível carregar as especialidades.</Text>
              <Pressable onPress={carregar} accessibilityRole="button" hitSlop={12}>
                <Text style={[tema.t(15, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}
          {estado === 'ok' && lista.length === 0 ? (
            <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Nenhuma especialidade cadastrada ainda. Toque no botão + para cadastrar a primeira.</Text>
          ) : null}
          {estado !== 'carregando'
            ? lista.map((item) => (
                <View key={String(item.id)} style={s.cartao}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Text style={tema.t(16, '700', tema.cores.titulo)}>{item.nome}</Text>
                      <View style={[s.selo, { backgroundColor: item.ativo ? tema.cores.fundoSucesso : tema.cores.fundoBotaoVoltar }]}>
                        <Text style={tema.t(12, '700', item.ativo ? tema.cores.sucesso : tema.cores.textoSuave)}>{item.ativo ? 'Ativo' : 'Inativo'}</Text>
                      </View>
                    </View>
                    {item.descricao ? <Text style={[tema.t(13, '400', tema.cores.textoSuave, 1.4), { marginTop: 4 }]}>{item.descricao}</Text> : null}
                  </View>
                  <Pressable
                    onPress={() => abrir(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${item.nome}`}
                    style={({ pressed }) => [s.editar, tema.alto && { borderColor: '#0a7d96', borderWidth: 2 }, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={tema.t(13, '700', '#0a7d96')}>Editar</Text>
                  </Pressable>
                </View>
              ))
            : null}
        </ScrollView>
        <BotaoNovo rotulo="Cadastrar nova especialidade" aoPressionar={() => abrir()} />
      </View>
      <BarraNavegacao itens={ITENS_ADMIN} itemAtivo="especialidades" />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    ...sombra(0.05, 14, 4),
  },
  selo: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999 },
  editar: { minHeight: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: '#8fe3f1', borderRadius: 10, backgroundColor: '#ffffff', justifyContent: 'center' },
}));
