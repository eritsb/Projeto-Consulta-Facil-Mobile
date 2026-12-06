// Clínicas do administrador: lista, cadastro/edição e ativar/desativar.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';

import { Botao, BotaoVoltar } from '../../componentes/basicos';
import { CampoTexto, Seletor, type AparenciaCampo } from '../../componentes/campos';
import { AvisoToast, FolhaConfirmacao, type Aviso } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_ADMIN, Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { useAuth } from '../../contexto/AuthContext';
import { alterarStatusClinica, carregarClinicasAdmin, formatarCnpj, salvarClinica, type ClinicaAdmin, type FormularioClinica } from '../../servicos/clinicasAdmin';
import { cnpjValido, emailValido, formatarTelefone, telefoneValido } from '../../servicos/formatos';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';

const FORMULARIO_VAZIO: FormularioClinica = { id: null, nome: '', cnpj: '', endereco: '', bairro: '', telefone: '', email: '', horario: '', ativo: true };

type Erros = Partial<Record<keyof FormularioClinica, string>>;

function validar(dados: FormularioClinica): Erros {
  const erros: Erros = {};
  if (dados.nome.trim().length < 3) erros.nome = 'Informe o nome da clínica.';
  if (!cnpjValido(dados.cnpj)) erros.cnpj = 'O CNPJ precisa ter 14 números.';
  if (dados.endereco.trim().length < 3) erros.endereco = 'Informe a rua e o número.';
  if (dados.telefone.trim() && !telefoneValido(dados.telefone)) erros.telefone = 'Informe o telefone com DDD, por exemplo (81) 3333-0000.';
  if (dados.email.trim() && !emailValido(dados.email)) erros.email = 'Informe um e-mail válido.';
  return erros;
}

export const APARENCIA_ADMIN: AparenciaCampo = { altura: 50, raio: 14, borda: 1, tamanhoRotulo: 14, pesoRotulo: '600' };

// Topo branco das telas de gestão: voltar + título (+ ação opcional)
export function TopoGestao({ titulo, aoVoltar, children }: { titulo: string; aoVoltar: () => void; children?: ReactNode }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: '#ffffff' }}>
      <BotaoVoltar aoPressionar={aoVoltar} />
      <Text style={[tema.t(18, '700', tema.cores.titulo), { flex: 1 }]} accessibilityRole="header" numberOfLines={1}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

// Botão redondo "+" flutuante, acima das abas
export function BotaoNovo({ rotulo, aoPressionar }: { rotulo: string; aoPressionar: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        position: 'absolute',
        right: 20,
        bottom: 16,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: tema.cores.primaria,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.85 : 1,
        ...sombra(0.4, 20, 8, tema.cores.primaria),
      })}
    >
      <Text style={[tema.t(30, '400', '#ffffff'), { lineHeight: 34 }]}>+</Text>
    </Pressable>
  );
}

// No Android, o botão voltar fecha o formulário em vez de sair da tela
export function useVoltarFecha(aberto: boolean, fechar: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!aberto) return undefined;
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
        fechar();
        return true;
      });
      return () => assinatura.remove();
    }, [aberto, fechar]),
  );
}

export function ClinicasAdminTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario } = useAuth();
  const token = usuario?.token ?? null;

  const [clinicas, setClinicas] = useState<ClinicaAdmin[]>([]);
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'ok'>('carregando');
  const [aviso, setAviso] = useState<Aviso>(null);
  const [formulario, setFormulario] = useState<FormularioClinica | null>(null);
  const [erros, setErros] = useState<Erros>({});
  const [erroEnvio, setErroEnvio] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [alvoStatus, setAlvoStatus] = useState<ClinicaAdmin | null>(null);
  const [alterando, setAlterando] = useState(false);
  const fecharAviso = useCallback(() => setAviso(null), []);

  const carregar = useCallback(async () => {
    setEstado('carregando');
    try {
      setClinicas(await carregarClinicasAdmin(token));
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

  function abrirCadastro() {
    setFormulario({ ...FORMULARIO_VAZIO });
    setErros({});
    setErroEnvio('');
  }

  function abrirEdicao(c: ClinicaAdmin) {
    setFormulario({
      id: c.id,
      nome: c.nome,
      cnpj: formatarCnpj(c.cnpj),
      endereco: c.endereco,
      bairro: c.bairro,
      telefone: formatarTelefone(c.telefone),
      email: c.email,
      horario: c.horario,
      ativo: c.ativo,
    });
    setErros({});
    setErroEnvio('');
  }

  function alterarCampo<K extends keyof FormularioClinica>(campo: K, valor: FormularioClinica[K]) {
    setFormulario((f) => f && { ...f, [campo]: valor });
    if (erros[campo]) setErros((e) => ({ ...e, [campo]: undefined }));
  }

  async function enviarFormulario() {
    if (!formulario) return;
    const encontrados = validar(formulario);
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    setSalvando(true);
    setErroEnvio('');
    try {
      await salvarClinica(formulario, token);
      const editando = formulario.id != null;
      setFormulario(null);
      await carregar();
      setAviso({ tipo: 'sucesso', titulo: editando ? 'Clínica atualizada' : 'Clínica cadastrada', texto: `${formulario.nome.trim()} foi salva com sucesso.` });
    } catch (e) {
      setErroEnvio(e instanceof Error ? e.message : 'Não foi possível salvar a clínica.');
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarStatus() {
    if (!alvoStatus) return;
    const novoStatus = !alvoStatus.ativo;
    setAlterando(true);
    try {
      await alterarStatusClinica(alvoStatus, novoStatus, token);
      setClinicas(await carregarClinicasAdmin(token));
      setAviso({
        tipo: 'sucesso',
        titulo: novoStatus ? 'Clínica ativada' : 'Clínica desativada',
        texto: `${alvoStatus.nome} agora está ${novoStatus ? 'ativa' : 'inativa'}.`,
      });
    } catch (e) {
      setAviso({ tipo: 'erro', titulo: 'Não foi possível alterar o status', texto: e instanceof Error ? e.message : 'Tente novamente.' });
    } finally {
      setAlterando(false);
      setAlvoStatus(null);
    }
  }

  // ---------- Formulário (cadastrar / editar) ----------
  if (formulario) {
    const editando = formulario.id != null;
    return (
      <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
        <TopoGestao titulo={editando ? 'Editar Clínica' : 'Cadastrar Clínica'} aoVoltar={fecharFormulario} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled">
          <CampoTexto rotulo="Nome da clínica" placeholder="Ex: Clínica Boa Saúde" valor={formulario.nome} aoMudar={(v) => alterarCampo('nome', v)} erro={erros.nome} aparencia={APARENCIA_ADMIN} />
          <CampoTexto
            rotulo="CNPJ"
            placeholder="00.000.000/0001-00"
            teclado="number-pad"
            valor={formulario.cnpj}
            aoMudar={(v) => alterarCampo('cnpj', formatarCnpj(v))}
            erro={erros.cnpj}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto rotulo="Endereço" placeholder="Rua, número" valor={formulario.endereco} aoMudar={(v) => alterarCampo('endereco', v)} erro={erros.endereco} aparencia={APARENCIA_ADMIN} />
          <CampoTexto rotulo="Bairro" placeholder="Ex: Boa Viagem" valor={formulario.bairro} aoMudar={(v) => alterarCampo('bairro', v)} aparencia={APARENCIA_ADMIN} />
          <CampoTexto
            rotulo="Telefone"
            placeholder="(81) 0000-0000"
            teclado="phone-pad"
            autoCompletar="tel"
            valor={formulario.telefone}
            aoMudar={(v) => alterarCampo('telefone', formatarTelefone(v))}
            erro={erros.telefone}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto
            rotulo="E-mail"
            placeholder="contato@clinica.com"
            teclado="email-address"
            valor={formulario.email}
            aoMudar={(v) => alterarCampo('email', v)}
            erro={erros.email}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto rotulo="Horário de funcionamento" placeholder="Ex: 07:00–19:00" valor={formulario.horario} aoMudar={(v) => alterarCampo('horario', v)} aparencia={APARENCIA_ADMIN} />
          <Seletor
            rotulo="Status"
            valor={formulario.ativo ? 'ativo' : 'inativo'}
            opcoes={[
              { valor: 'ativo', rotulo: 'Ativo' },
              { valor: 'inativo', rotulo: 'Inativo' },
            ]}
            aoMudar={(v) => alterarCampo('ativo', v === 'ativo')}
            aparencia={APARENCIA_ADMIN}
          />
          {erroEnvio ? (
            <Text style={tema.t(14, '500', '#b3261e', 1.4)} accessibilityRole="alert">
              {erroEnvio}
            </Text>
          ) : null}
          <Botao texto={salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar clínica'} aoPressionar={enviarFormulario} desabilitado={salvando} raio={16} />
          <Botao texto="Cancelar" variante="contorno" aoPressionar={fecharFormulario} desabilitado={salvando} raio={16} />
        </ScrollView>
      </Tela>
    );
  }

  // ---------- Lista ----------
  return (
    <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
      <TopoGestao titulo="Clínicas" aoVoltar={() => router.replace('/admin/inicio')} />
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 96, gap: 14 }}>
          {estado === 'carregando' ? <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Carregando clínicas...</Text> : null}
          {estado === 'erro' ? (
            <View accessibilityRole="alert" style={{ gap: 6, alignItems: 'flex-start' }}>
              <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Não foi possível carregar as clínicas.</Text>
              <Pressable onPress={carregar} accessibilityRole="button" hitSlop={12}>
                <Text style={[tema.t(15, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}
          {estado === 'ok' && clinicas.length === 0 ? (
            <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Nenhuma clínica cadastrada ainda. Toque no botão + para cadastrar a primeira.</Text>
          ) : null}
          {estado !== 'carregando'
            ? clinicas.map((c) => {
                const local = [c.bairro || c.endereco, c.cnpj && `CNPJ ${formatarCnpj(c.cnpj)}`].filter(Boolean).join(' · ');
                const contato = [c.telefone, c.email].filter(Boolean).join(' · ');
                return (
                  <View key={String(c.id)} style={s.cartao}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <Text style={[tema.t(17, '700', tema.cores.titulo), { flex: 1 }]}>{c.nome}</Text>
                      <View style={[s.selo, { backgroundColor: c.ativo ? tema.cores.fundoSucesso : tema.cores.fundoBotaoVoltar }]}>
                        <Text style={tema.t(12, '700', c.ativo ? tema.cores.sucesso : tema.cores.textoSuave)}>{c.ativo ? 'Ativo' : 'Inativo'}</Text>
                      </View>
                    </View>
                    {local ? <Linha icone="📍" texto={local} suave /> : null}
                    {contato ? <Linha icone="📞" texto={contato} /> : null}
                    {c.horario ? <Linha icone="🕒" texto={c.horario} /> : null}
                    {c.especialidades.length > 0 ? <Linha icone="🩺" texto={c.especialidades.join(', ')} /> : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                      <BotaoAcao texto="Editar" rotulo={`Editar ${c.nome}`} borda="#8fe3f1" cor="#0a7d96" aoPressionar={() => abrirEdicao(c)} />
                      {c.ativo ? (
                        <BotaoAcao texto="Desativar" rotulo={`Desativar ${c.nome}`} borda="#ffc9cf" cor="#d92d3f" aoPressionar={() => setAlvoStatus(c)} />
                      ) : (
                        <BotaoAcao texto="Ativar" rotulo={`Ativar ${c.nome}`} borda="#b6e6c5" cor={tema.cores.sucesso} aoPressionar={() => setAlvoStatus(c)} />
                      )}
                    </View>
                  </View>
                );
              })
            : null}
        </ScrollView>
        <BotaoNovo rotulo="Cadastrar nova clínica" aoPressionar={abrirCadastro} />
      </View>
      <BarraNavegacao itens={ITENS_ADMIN} itemAtivo="clinicas" />

      <FolhaConfirmacao
        aberta={alvoStatus !== null}
        titulo={alvoStatus?.ativo ? 'Desativar clínica?' : 'Ativar clínica?'}
        texto={
          alvoStatus?.ativo
            ? `${alvoStatus?.nome} ficará inacessível para os pacientes: não aparecerá no agendamento e as consultas dela não poderão ser reagendadas. Os agendamentos já feitos continuam existindo e podem ser cancelados.`
            : `${alvoStatus?.nome ?? ''} voltará a aparecer para os pacientes no agendamento.`
        }
        rotuloConfirmar={alvoStatus?.ativo ? 'Desativar' : 'Ativar'}
        perigo={Boolean(alvoStatus?.ativo)}
        enviando={alterando}
        aoConfirmar={confirmarStatus}
        aoCancelar={() => setAlvoStatus(null)}
      />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

function Linha({ icone, texto, suave }: { icone: string; texto: string; suave?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      <Text style={tema.t(14)} importantForAccessibility="no" accessibilityElementsHidden>
        {icone}
      </Text>
      <Text style={[tema.t(14, '400', suave ? tema.cores.textoSuave : tema.cores.texto, 1.4), { flex: 1 }]}>{texto}</Text>
    </View>
  );
}

export function BotaoAcao({ texto, rotulo, borda, cor, aoPressionar }: { texto: string; rotulo?: string; borda: string; cor: string; aoPressionar: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={aoPressionar}
      accessibilityRole="button"
      accessibilityLabel={rotulo ?? texto}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        borderWidth: tema.alto ? 2 : 1,
        borderColor: tema.alto ? cor : borda,
        borderRadius: 12,
        backgroundColor: '#ffffff',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Text style={tema.t(14, '700', cor)}>{texto}</Text>
    </Pressable>
  );
}

const criarEstilos = estilos((tema) => ({
  cartao: { padding: 16, borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 18, backgroundColor: '#ffffff', ...sombra(0.05, 14, 4) },
  selo: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999 },
}));
