// Equipe (profissionais) do administrador: lista, cadastro/edição e grade de disponibilidade.

import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Botao } from '../../componentes/basicos';
import { CampoTexto, Seletor } from '../../componentes/campos';
import { AvisoToast, type Aviso } from '../../componentes/folhas';
import { BarraNavegacao, ITENS_ADMIN, Tela } from '../../componentes/navegacao';
import { useCarregarAoAbrir } from '../../componentes/useCarregarAoAbrir';
import { useAuth } from '../../contexto/AuthContext';
import {
  aplicarGrade,
  carregarEquipe,
  carregarGrade,
  chaveDaCelula,
  CONSELHOS_COMUNS,
  DIAS_DA_GRADE,
  HORARIOS_DA_GRADE,
  HORIZONTE_DIAS,
  iniciaisDoNome,
  planejarGrade,
  salvarProfissional,
  TAMANHO_MINIMO_SENHA,
  type DadosEquipe,
  type FormularioProfissional,
  type Grade,
  type ProfissionalAdmin,
} from '../../servicos/equipeAdmin';
import { cpfValido, emailValido, formatarCpf, formatarTelefone, telefoneValido } from '../../servicos/formatos';
import { estilos, sombra, useEstilos, useTema } from '../../tema/TemaContext';
import { APARENCIA_ADMIN, BotaoAcao, BotaoNovo, TopoGestao, useVoltarFecha } from './ClinicasAdmin';

const FORMULARIO_VAZIO: FormularioProfissional = {
  id: null,
  nome: '',
  cpf: '',
  conselho: 'CRM-PE',
  registro: '',
  especialidade: '',
  telefone: '',
  email: '',
  senha: '',
  idClinica: '',
  ativo: true,
};

type Erros = Partial<Record<keyof FormularioProfissional, string>>;

function validar(f: FormularioProfissional): Erros {
  const erros: Erros = {};
  if (f.nome.trim().length < 3) erros.nome = 'Informe o nome completo.';
  if (!cpfValido(f.cpf)) erros.cpf = 'O CPF precisa ter 11 números.';
  if (!f.conselho.trim()) erros.conselho = 'Informe o conselho.';
  if (!f.registro.trim()) erros.registro = 'Informe o número.';
  if (!f.especialidade) erros.especialidade = 'Escolha a especialidade.';
  if (f.telefone.trim() && !telefoneValido(f.telefone)) erros.telefone = 'Informe o telefone com DDD, por exemplo (81) 99999-0000.';
  if (!f.email.trim() || !emailValido(f.email)) erros.email = 'Informe um e-mail válido. Ele será usado para entrar no app.';
  if (f.id == null && f.senha.length < TAMANHO_MINIMO_SENHA) erros.senha = `A senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`;
  if (f.id != null && f.senha && f.senha.length < TAMANHO_MINIMO_SENHA) erros.senha = `A nova senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`;
  if (!f.idClinica) erros.idClinica = 'Escolha a clínica.';
  return erros;
}

const PALETAS = [
  { fundo: '#d5f6ee', cor: '#0b7a62' },
  { fundo: '#f1e6fd', cor: '#7c22d6' },
  { fundo: '#dce9fd', cor: '#1f55c9' },
];

export function EquipeAdminTela() {
  const tema = useTema();
  const s = useEstilos(criarEstilos);
  const { usuario } = useAuth();
  const token = usuario?.token ?? null;

  const [dados, setDados] = useState<DadosEquipe>({ profissionais: [], clinicas: [], especialidades: [] });
  const [estado, setEstado] = useState<'carregando' | 'erro' | 'ok'>('carregando');
  const [aviso, setAviso] = useState<Aviso>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);
  const [tela, setTela] = useState<'lista' | 'formulario' | 'disponibilidade'>('lista');
  const [formulario, setFormulario] = useState<FormularioProfissional>(FORMULARIO_VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [erroEnvio, setErroEnvio] = useState('');
  const [salvando, setSalvando] = useState(false);

  const [idDisponibilidade, setIdDisponibilidade] = useState<number | string | null>(null);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [estadoGrade, setEstadoGrade] = useState<'carregando' | 'erro' | 'ok'>('carregando');
  const [salvandoGrade, setSalvandoGrade] = useState(false);

  const carregar = useCallback(async () => {
    setEstado('carregando');
    try {
      setDados(await carregarEquipe(token));
      setEstado('ok');
    } catch {
      setEstado('erro');
    }
  }, [token]);
  useCarregarAoAbrir(carregar);

  const voltarParaLista = useCallback(() => {
    if (!salvando && !salvandoGrade) setTela('lista');
  }, [salvando, salvandoGrade]);
  useVoltarFecha(tela !== 'lista', voltarParaLista);

  // ---------- Formulário ----------
  function abrirCadastro() {
    setFormulario({ ...FORMULARIO_VAZIO });
    setErros({});
    setErroEnvio('');
    setTela('formulario');
  }

  function abrirEdicao(p: ProfissionalAdmin) {
    setFormulario({
      id: p.id,
      nome: p.nomeCadastro,
      cpf: formatarCpf(p.cpf),
      conselho: p.conselho || 'CRM-PE',
      registro: String(p.registro),
      especialidade: p.idEspecialidade == null ? '' : String(p.idEspecialidade),
      telefone: formatarTelefone(p.telefone),
      email: p.email,
      senha: '',
      idClinica: p.idClinica == null ? '' : String(p.idClinica),
      ativo: p.ativo,
    });
    setErros({});
    setErroEnvio('');
    setTela('formulario');
  }

  function alterarCampo<K extends keyof FormularioProfissional>(campo: K, valor: FormularioProfissional[K]) {
    setFormulario((f) => ({ ...f, [campo]: valor }));
    if (erros[campo]) setErros((e) => ({ ...e, [campo]: undefined }));
  }

  async function enviarFormulario() {
    const encontrados = validar(formulario);
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    const editando = formulario.id != null;
    const original = dados.profissionais.find((p) => p.id === formulario.id);
    setSalvando(true);
    setErroEnvio('');
    try {
      await salvarProfissional(formulario, token);
      const novos = await carregarEquipe(token);
      setDados(novos);
      // Só dizemos que o status mudou se o servidor realmente o aplicou
      if (editando && original && original.ativo !== formulario.ativo) {
        const atual = novos.profissionais.find((p) => p.id === formulario.id);
        if (!atual || atual.ativo !== formulario.ativo) {
          setTela('lista');
          setAviso({ tipo: 'erro', titulo: 'Dados salvos, mas o status não mudou', texto: 'O servidor não aplicou a mudança de Ativo/Inativo.' });
          return;
        }
      }
      setTela('lista');
      setAviso({ tipo: 'sucesso', titulo: editando ? 'Profissional atualizado' : 'Profissional cadastrado', texto: `${formulario.nome.trim()} foi salvo com sucesso.` });
    } catch (e) {
      setErroEnvio(e instanceof Error ? e.message : 'Não foi possível salvar o profissional.');
    } finally {
      setSalvando(false);
    }
  }

  // ---------- Disponibilidade ----------
  const carregarDisponibilidade = useCallback(
    async (id: number | string) => {
      setEstadoGrade('carregando');
      try {
        const dadosGrade = await carregarGrade(id, token);
        setGrade(dadosGrade);
        setSelecionadas(new Set(dadosGrade.ativas));
        setEstadoGrade('ok');
      } catch {
        setEstadoGrade('erro');
      }
    },
    [token],
  );

  function abrirDisponibilidade(p: ProfissionalAdmin) {
    setAviso(null);
    setIdDisponibilidade(p.id);
    setGrade(null);
    setTela('disponibilidade');
    carregarDisponibilidade(p.id);
  }

  function trocarProfissional(id: string) {
    const p = dados.profissionais.find((x) => String(x.id) === id);
    if (!p) return;
    setIdDisponibilidade(p.id);
    carregarDisponibilidade(p.id);
  }

  function alternarHorario(dia: number, hora: string) {
    const celula = chaveDaCelula(dia, hora);
    setSelecionadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(celula)) novo.delete(celula);
      else novo.add(celula);
      return novo;
    });
  }

  const alterado = useMemo(() => {
    if (!grade) return false;
    if (grade.ativas.size !== selecionadas.size) return true;
    return [...selecionadas].some((c) => !grade.ativas.has(c));
  }, [grade, selecionadas]);

  async function salvarDisponibilidade() {
    if (!grade || !alterado || idDisponibilidade == null) return;
    const plano = planejarGrade(grade.registros, grade.ativas, selecionadas);
    setSalvandoGrade(true);
    try {
      const falhas = await aplicarGrade(plano, idDisponibilidade, token);
      await carregarDisponibilidade(idDisponibilidade);
      if (falhas > 0) {
        setAviso({
          tipo: 'erro',
          titulo: 'Salvo em parte',
          texto: `${falhas} ${falhas === 1 ? 'horário não pôde ser alterado' : 'horários não puderam ser alterados'}. Horário que já teve consulta marcada não pode ser excluído. Confira a grade.`,
        });
      } else if (plano.mantidasPorReserva > 0) {
        setAviso({ tipo: 'sucesso', titulo: 'Disponibilidade salva', texto: 'Horários com consulta marcada foram mantidos.' });
      } else {
        setAviso({ tipo: 'sucesso', titulo: 'Disponibilidade salva', texto: 'A agenda do profissional foi atualizada.' });
      }
    } catch {
      setAviso({ tipo: 'erro', titulo: 'Não foi possível salvar', texto: 'Verifique a conexão e tente de novo.' });
    } finally {
      setSalvandoGrade(false);
    }
  }

  // ---------- Telas ----------
  if (tela === 'formulario') {
    const editando = formulario.id != null;
    const especialidades = dados.especialidades
      .filter((e) => e.ativo !== false || String(e.id) === formulario.especialidade)
      .map((e) => ({ valor: String(e.id), rotulo: `${e.nome}${e.ativo === false ? ' (inativa)' : ''}` }));
    const clinicas = dados.clinicas
      .filter((c) => c.ativo || String(c.id) === formulario.idClinica)
      .map((c) => ({ valor: String(c.id), rotulo: `${c.nome}${c.ativo ? '' : ' (inativa)'}` }));
    return (
      <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
        <TopoGestao titulo={editando ? 'Editar Profissional' : 'Cadastrar Profissional'} aoVoltar={voltarParaLista} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled">
          <CampoTexto rotulo="Nome completo" placeholder="Dr. Nome Sobrenome" maiusculas="words" valor={formulario.nome} aoMudar={(v) => alterarCampo('nome', v)} erro={erros.nome} aparencia={APARENCIA_ADMIN} />
          <CampoTexto
            rotulo="CPF"
            placeholder="000.000.000-00"
            teclado="number-pad"
            valor={formulario.cpf}
            aoMudar={(v) => alterarCampo('cpf', formatarCpf(v))}
            erro={erros.cpf}
            aparencia={APARENCIA_ADMIN}
          />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <CampoTexto
              rotulo="Conselho"
              maiusculas="characters"
              valor={formulario.conselho}
              aoMudar={(v) => alterarCampo('conselho', v)}
              erro={erros.conselho}
              aparencia={APARENCIA_ADMIN}
              estilo={{ flex: 1 }}
            />
            <CampoTexto
              rotulo="Nº do registro"
              placeholder="00.000"
              valor={formulario.registro}
              aoMudar={(v) => alterarCampo('registro', v)}
              erro={erros.registro}
              aparencia={APARENCIA_ADMIN}
              estilo={{ flex: 1 }}
            />
          </View>
          {/* Sugestões de conselho (na web é uma lista de opções do campo) */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -4 }} accessibilityLabel="Conselhos comuns">
            {CONSELHOS_COMUNS.map((c) => {
              const ativo = formulario.conselho === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => alterarCampo('conselho', c)}
                  accessibilityRole="button"
                  accessibilityLabel={`Usar conselho ${c}`}
                  accessibilityState={{ selected: ativo }}
                  style={[s.sugestao, ativo && { borderColor: tema.cores.primaria, backgroundColor: tema.cores.primariaClara }]}
                >
                  <Text style={tema.t(13, '600', ativo ? tema.cores.primaria : tema.cores.texto)}>{c}</Text>
                </Pressable>
              );
            })}
          </View>
          <Seletor
            rotulo="Especialidade"
            valor={formulario.especialidade}
            opcoes={especialidades}
            aoMudar={(v) => alterarCampo('especialidade', v)}
            erro={erros.especialidade}
            dica={dados.especialidades.every((e) => e.ativo === false) ? 'Nenhuma especialidade ativa. Cadastre ou ative uma na aba Especialid.' : undefined}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto
            rotulo="Telefone"
            placeholder="(81) 99999-0000"
            teclado="phone-pad"
            valor={formulario.telefone}
            aoMudar={(v) => alterarCampo('telefone', formatarTelefone(v))}
            erro={erros.telefone}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto
            rotulo="E-mail"
            placeholder="profissional@email.com"
            teclado="email-address"
            autoCompletar="off"
            valor={formulario.email}
            aoMudar={(v) => alterarCampo('email', v)}
            erro={erros.email}
            aparencia={APARENCIA_ADMIN}
          />
          <CampoTexto
            rotulo={editando ? 'Nova senha (opcional)' : 'Senha de acesso'}
            placeholder={editando ? 'Deixe em branco para manter a atual' : `Mínimo de ${TAMANHO_MINIMO_SENHA} caracteres`}
            senha
            autoCompletar="new-password"
            valor={formulario.senha}
            aoMudar={(v) => alterarCampo('senha', v)}
            erro={erros.senha}
            dica={editando ? undefined : 'É a senha que o profissional usará, com o e-mail acima, para entrar no app.'}
            aparencia={APARENCIA_ADMIN}
          />
          <Seletor
            rotulo="Clínica vinculada"
            valor={formulario.idClinica}
            opcoes={clinicas}
            placeholder="Selecionar clínica..."
            aoMudar={(v) => alterarCampo('idClinica', v)}
            erro={erros.idClinica}
            aparencia={APARENCIA_ADMIN}
          />
          <Seletor
            rotulo="Status"
            valor={formulario.ativo ? 'ativo' : 'inativo'}
            opcoes={[
              { valor: 'ativo', rotulo: 'Ativo' },
              { valor: 'inativo', rotulo: 'Inativo' },
            ]}
            aoMudar={(v) => alterarCampo('ativo', v === 'ativo')}
            dica={formulario.ativo ? undefined : 'Profissional inativo não aparece para os pacientes e não consegue entrar no app.'}
            aparencia={APARENCIA_ADMIN}
          />
          {erroEnvio ? (
            <Text style={tema.t(14, '500', '#b3261e', 1.4)} accessibilityRole="alert">
              {erroEnvio}
            </Text>
          ) : null}
          <Botao texto={salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Salvar profissional'} aoPressionar={enviarFormulario} desabilitado={salvando} raio={16} />
          <Botao texto="Cancelar" variante="contorno" aoPressionar={voltarParaLista} desabilitado={salvando} raio={16} />
        </ScrollView>
      </Tela>
    );
  }

  if (tela === 'disponibilidade') {
    return (
      <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
        <TopoGestao titulo="Disponibilidade" aoVoltar={voltarParaLista} />
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 32 }}>
          <Seletor
            rotulo="PROFISSIONAL"
            valor={idDisponibilidade == null ? '' : String(idDisponibilidade)}
            opcoes={dados.profissionais.map((p) => ({ valor: String(p.id), rotulo: p.nome }))}
            aoMudar={trocarProfissional}
            desabilitado={salvandoGrade}
            aparencia={{ ...APARENCIA_ADMIN, tamanhoRotulo: 12, pesoRotulo: '700', corRotulo: tema.cores.textoClaro }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 20 }}>
            <Text style={s.rotuloSecao} accessibilityRole="header">
              HORÁRIOS DISPONÍVEIS
            </Text>
            <Text style={tema.t(12, '400', tema.cores.textoClaro)}>Toque para ativar/desativar</Text>
          </View>
          <Text style={[tema.t(13, '400', tema.cores.textoSuave, 1.4), { marginTop: 6 }]}>
            Azul = disponível. Vale para as próximas {HORIZONTE_DIAS / 7} semanas. Contorno tracejado = já tem consulta marcada (esse horário não pode ser removido).
          </Text>
          {estadoGrade === 'carregando' ? <Text style={[tema.t(15, '400', tema.cores.textoSuave), { marginTop: 14 }]}>Carregando horários...</Text> : null}
          {estadoGrade === 'erro' ? (
            <View accessibilityRole="alert" style={{ gap: 6, marginTop: 14, alignItems: 'flex-start' }}>
              <Text style={tema.t(15, '400', tema.cores.textoSuave)}>Não foi possível carregar os horários.</Text>
              <Pressable onPress={() => idDisponibilidade != null && carregarDisponibilidade(idDisponibilidade)} accessibilityRole="button" hitSlop={12}>
                <Text style={[tema.t(15, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}
          {estadoGrade === 'ok' && grade
            ? DIAS_DA_GRADE.map((dia) => (
                <View key={dia.numero} style={{ marginTop: 14 }} accessibilityLabel={dia.rotulo}>
                  <Text style={tema.t(13, '700', tema.cores.texto)}>{dia.rotulo}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                    {HORARIOS_DA_GRADE.map((hora) => {
                      const celula = chaveDaCelula(dia.numero, hora);
                      const ativa = selecionadas.has(celula);
                      const reservada = grade.reservadas.has(celula);
                      return (
                        <Pressable
                          key={hora}
                          onPress={() => alternarHorario(dia.numero, hora)}
                          disabled={salvandoGrade}
                          accessibilityRole="switch"
                          accessibilityState={{ checked: ativa, disabled: salvandoGrade }}
                          accessibilityLabel={`${dia.rotulo} ${hora}${reservada ? ', com consulta marcada' : ''}`}
                          style={[
                            s.hora,
                            ativa && { borderColor: tema.cores.primaria, backgroundColor: tema.cores.primaria },
                            reservada && { borderStyle: 'dashed', borderWidth: 2, borderColor: '#0a7d96' },
                            salvandoGrade && { opacity: 0.6 },
                          ]}
                        >
                          <Text style={tema.t(13, '700', ativa ? '#ffffff' : tema.cores.textoSuave)}>
                            {ativa ? '✓ ' : ''}
                            {hora}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))
            : null}
          {estadoGrade === 'ok' ? (
            <Botao
              texto={salvandoGrade ? 'Salvando...' : 'Salvar disponibilidade'}
              aoPressionar={salvarDisponibilidade}
              desabilitado={!alterado || salvandoGrade}
              raio={16}
              estilo={{ marginTop: 22 }}
            />
          ) : null}
        </ScrollView>
        <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
      </Tela>
    );
  }

  return (
    <Tela fundo="#f0f9ff" fundoTopo="#ffffff">
      <TopoGestao titulo="Profissionais" aoVoltar={() => router.replace('/admin/inicio')} />
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 96, gap: 14 }}>
          {estado === 'carregando' ? <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Carregando profissionais...</Text> : null}
          {estado === 'erro' ? (
            <View accessibilityRole="alert" style={{ gap: 6, alignItems: 'flex-start' }}>
              <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Não foi possível carregar os profissionais e as especialidades.</Text>
              <Pressable onPress={carregar} accessibilityRole="button" hitSlop={12}>
                <Text style={[tema.t(15, '700', tema.cores.primaria), { textDecorationLine: 'underline' }]}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}
          {estado === 'ok' && dados.profissionais.length === 0 ? (
            <Text style={tema.t(15, '400', tema.cores.textoSuave, 1.5)}>Nenhum profissional cadastrado ainda. Toque no botão + para cadastrar o primeiro.</Text>
          ) : null}
          {estado !== 'carregando'
            ? dados.profissionais.map((p, i) => {
                const paleta = PALETAS[i % 3];
                const contato = [p.telefone, p.email].filter(Boolean).join(' · ');
                return (
                  <View key={String(p.id)} style={s.cartao}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                      <View style={[s.avatar, { backgroundColor: paleta.fundo }]} importantForAccessibility="no-hide-descendants">
                        <Text style={tema.t(17, '800', paleta.cor)}>{iniciaisDoNome(p.nome)}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={tema.t(17, '700', tema.cores.titulo)}>{p.nome}</Text>
                        <Text style={[tema.t(13, '400', tema.cores.textoSuave), { marginTop: 2 }]}>{[p.crm, p.especialidade].filter(Boolean).join(' · ')}</Text>
                        {p.clinicaNome ? <Text style={[tema.t(13, '400', tema.cores.textoSuave), { marginTop: 2 }]}>🏥 {p.clinicaNome}</Text> : null}
                      </View>
                      <View style={[s.selo, { backgroundColor: p.ativo ? tema.cores.fundoSucesso : tema.cores.fundoBotaoVoltar }]}>
                        <Text style={tema.t(12, '700', p.ativo ? tema.cores.sucesso : tema.cores.textoSuave)}>{p.ativo ? 'Ativo' : 'Inativo'}</Text>
                      </View>
                    </View>
                    {contato ? <Text style={[tema.t(14, '400', tema.cores.texto, 1.4), { marginTop: 6 }]}>📞 {contato}</Text> : null}
                    {p.cpf ? <Text style={[tema.t(14, '400', tema.cores.texto, 1.4), { marginTop: 6 }]}>CPF {formatarCpf(p.cpf)}</Text> : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                      <BotaoAcao texto="Editar" rotulo={`Editar ${p.nome}`} borda="#8fe3f1" cor="#0a7d96" aoPressionar={() => abrirEdicao(p)} />
                      <BotaoAcao texto="Disponibilidade" rotulo={`Disponibilidade de ${p.nome}`} borda={tema.cores.borda} cor={tema.cores.titulo} aoPressionar={() => abrirDisponibilidade(p)} />
                    </View>
                  </View>
                );
              })
            : null}
        </ScrollView>
        {estado === 'ok' ? <BotaoNovo rotulo="Cadastrar novo profissional" aoPressionar={abrirCadastro} /> : null}
      </View>
      <BarraNavegacao itens={ITENS_ADMIN} itemAtivo="equipe" />
      <AvisoToast aviso={aviso} aoFechar={fecharAviso} />
    </Tela>
  );
}

const criarEstilos = estilos((tema) => ({
  cartao: { padding: 16, borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 18, backgroundColor: '#ffffff', ...sombra(0.05, 14, 4) },
  selo: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999 },
  avatar: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sugestao: { minHeight: 36, paddingHorizontal: 12, borderWidth: 1, borderColor: tema.cores.borda, borderRadius: 999, backgroundColor: '#ffffff', justifyContent: 'center' },
  rotuloSecao: { ...tema.t(12, '700', tema.cores.textoClaro), letterSpacing: 0.5 },
  hora: {
    minWidth: 64,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: tema.cores.borda,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
