import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Botao,
  Campo,
  Cartao,
  Carregando,
  EstadoErro,
  ModalConfirmacao,
  Tela,
  Toast,
  hojeIso,
  useRecurso,
} from '../../componentes';
import { usePreferencias } from '../../acessibilidade/PreferenciasContext';
import {
  alturaEscalada,
  fonteEscalada,
  paletaAcessivel,
} from '../../acessibilidade/estilos';
import { useAuth } from '../../contexto/AuthContext';
import { ApiError } from '../../servicos/api';
import { atualizarPaciente, buscarPaciente } from '../../servicos/pacientes';
import { salvarSessao } from '../../servicos/sessao';
import type { Preferencias } from '../../servicos/preferencias';
import { espacos } from '../../tema';
import { fontes } from '../../tema/fontes';
import type { AtualizarPacientePayload, Paciente } from '../../tipos/api';
import {
  dataParaIso,
  formatarCpf,
  formatarDataBr,
  formatarDataInput,
  formatarTelefone,
  somenteDigitos,
  validarEmail,
} from '../../utilitarios/formatos';
import { LinhaDetalhe } from '../agendamentos/LinhaDetalhe';
import { mensagemDeFalha } from '../agendamentos/comum';

type Formulario = {
  nome: string;
  email: string;
  telefone: string;
  dataNascimento: string;
  endereco: string;
};

type Erros = Partial<Record<keyof Formulario, string>>;

export function PerfilTela() {
  const { usuario, token, sair } = useAuth();
  const { preferencias } = usePreferencias();
  const estilos = useMemo(() => criarEstilos(preferencias), [preferencias]);

  const recurso = useRecurso(`perfil:${usuario?.id ?? 0}`, () =>
    usuario ? buscarPaciente(usuario.id, token) : Promise.reject(new Error('Sessão inválida.')),
  );

  const [pacienteAtualizado, setPacienteAtualizado] = useState<Paciente | null>(null);
  const [editando, setEditando] = useState(false);
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [saindo, setSaindo] = useState(false);

  const paciente = pacienteAtualizado ?? recurso.dados;

  function iniciarEdicao() {
    if (!paciente) return;

    setFormulario({
      nome: paciente.nome,
      email: paciente.email,
      telefone: paciente.telefone ? formatarTelefone(paciente.telefone) : '',
      dataNascimento: formatarDataBr(paciente.data_nascimento),
      endereco: paciente.endereco ?? '',
    });
    setErros({});
    setErroSalvar(null);
    setSucesso(null);
    setEditando(true);
  }

  function cancelarEdicao() {
    if (salvando) return;
    setEditando(false);
    setFormulario(null);
    setErros({});
    setErroSalvar(null);
  }

  function atualizarCampo(chave: keyof Formulario, valor: string) {
    setFormulario((atual) => (atual ? { ...atual, [chave]: valor } : atual));
    setErros((atuais) => ({ ...atuais, [chave]: undefined }));
  }

  function prepararAtualizacao(pacienteAtual: Paciente): {
    erros: Erros;
    payload: AtualizarPacientePayload;
  } {
    const errosEncontrados: Erros = {};
    const payload: AtualizarPacientePayload = {};

    if (!formulario) return { erros: errosEncontrados, payload };

    const nome = formulario.nome.trim();
    if (nome.length < 3) {
      errosEncontrados.nome = 'Informe seu nome completo (mínimo 3 letras).';
    } else if (nome !== pacienteAtual.nome) {
      payload.nome = nome;
    }

    const email = formulario.email.trim().toLowerCase();
    if (!validarEmail(email)) {
      errosEncontrados.email = 'Informe um e-mail válido.';
    } else if (email !== pacienteAtual.email.toLowerCase()) {
      payload.email = email;
    }

    const telefone = somenteDigitos(formulario.telefone);
    const telefoneAtual = pacienteAtual.telefone ? somenteDigitos(pacienteAtual.telefone) : '';
    if (telefone && (telefone.length < 10 || telefone.length > 11)) {
      errosEncontrados.telefone = 'Informe DDD e número (10 ou 11 dígitos).';
    } else if (telefone !== telefoneAtual) {
      payload.telefone = telefone;
    }

    const dataIso = dataParaIso(formulario.dataNascimento);
    if (!dataIso) {
      errosEncontrados.dataNascimento = 'Informe a data no formato DD/MM/AAAA.';
    } else if (dataIso > hojeIso()) {
      errosEncontrados.dataNascimento = 'A data de nascimento não pode estar no futuro.';
    } else if (dataIso !== pacienteAtual.data_nascimento) {
      payload.data_nascimento = dataIso;
    }

    const endereco = formulario.endereco.trim();
    if (endereco !== (pacienteAtual.endereco ?? '')) {
      payload.endereco = endereco;
    }

    return { erros: errosEncontrados, payload };
  }

  async function salvar() {
    if (!paciente || !usuario || !formulario || salvando) return;

    const { erros: errosEncontrados, payload } = prepararAtualizacao(paciente);
    setErros(errosEncontrados);

    if (Object.keys(errosEncontrados).length > 0) return;

    if (Object.keys(payload).length === 0) {
      setSucesso('Nenhuma alteração para salvar.');
      setEditando(false);
      setFormulario(null);
      return;
    }

    setSalvando(true);
    setErroSalvar(null);

    try {
      const atualizado = await atualizarPaciente(usuario.id, payload, token);
      setPacienteAtualizado(atualizado);
      setEditando(false);
      setFormulario(null);
      setSucesso('Dados atualizados com sucesso.');

      if (token && (payload.nome !== undefined || payload.email !== undefined)) {
        try {
          await salvarSessao(token, {
            ...usuario,
            nome: atualizado.nome,
            email: atualizado.email,
          });
        } catch {
          // A sessão salva será atualizada na próxima abertura do app.
        }
      }
    } catch (falha) {
      if (falha instanceof ApiError && falha.status === 409) {
        setErroSalvar('Este e-mail ou CPF já está em uso por outro cadastro.');
      } else {
        setErroSalvar(
          mensagemDeFalha(falha, 'Não foi possível salvar seus dados. Tente novamente.'),
        );
      }
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarSaida() {
    if (saindo) return;
    setSaindo(true);

    try {
      await sair();
      router.replace('/(auth)/boas-vindas');
    } catch {
      setConfirmandoSaida(false);
      setErroSalvar('Não foi possível sair da conta. Tente novamente.');
    } finally {
      setSaindo(false);
    }
  }

  function renderizarConteudo() {
    if (recurso.carregando) {
      return <Carregando mensagem="Carregando seu perfil..." />;
    }

    if (recurso.erro) {
      return <EstadoErro mensagem={recurso.erro} aoTentarNovamente={recurso.recarregar} />;
    }

    if (!paciente) {
      return <EstadoErro mensagem="Perfil não encontrado." aoTentarNovamente={recurso.recarregar} />;
    }

    if (editando && formulario) {
      return (
        <>
          {erroSalvar ? (
            <Toast mensagem={erroSalvar} tom="erro" aoFechar={() => setErroSalvar(null)} />
          ) : null}

          <Cartao>
            <Campo
              label="Nome completo"
              valor={formulario.nome}
              aoMudar={(valor) => atualizarCampo('nome', valor)}
              erro={erros.nome}
              autoCapitalize="words"
            />
            <Campo
              label="E-mail"
              valor={formulario.email}
              aoMudar={(valor) => atualizarCampo('email', valor)}
              erro={erros.email}
              tipoTeclado="email-address"
              autoCapitalize="none"
            />
            <Campo
              label="Telefone"
              valor={formulario.telefone}
              aoMudar={(valor) => atualizarCampo('telefone', formatarTelefone(valor))}
              erro={erros.telefone}
              tipoTeclado="phone-pad"
              placeholder="(81) 99999-9999"
            />
            <Campo
              label="Data de nascimento"
              valor={formulario.dataNascimento}
              aoMudar={(valor) => atualizarCampo('dataNascimento', formatarDataInput(valor))}
              erro={erros.dataNascimento}
              tipoTeclado="number-pad"
              placeholder="DD/MM/AAAA"
            />
            <Campo
              label="Endereço"
              valor={formulario.endereco}
              aoMudar={(valor) => atualizarCampo('endereco', valor)}
              multiline
              numeroLinhas={2}
            />
            <Text style={estilos.cpf}>CPF: {formatarCpf(paciente.cpf)} (não editável)</Text>
          </Cartao>

          <Botao titulo="Salvar alterações" aoPressionar={salvar} carregando={salvando} />
          <Botao
            titulo="Cancelar edição"
            aoPressionar={cancelarEdicao}
            variante="texto"
            desabilitado={salvando}
          />
        </>
      );
    }

    return (
      <>
        {sucesso ? (
          <Toast mensagem={sucesso} tom="sucesso" aoFechar={() => setSucesso(null)} />
        ) : null}
        {erroSalvar ? (
          <Toast mensagem={erroSalvar} tom="erro" aoFechar={() => setErroSalvar(null)} />
        ) : null}

        <Cartao>
          <Text style={estilos.nome}>{paciente.nome}</Text>
          <Text style={estilos.email}>{paciente.email}</Text>

          <View style={estilos.dados}>
            <LinhaDetalhe
              rotulo="CPF"
              valor={formatarCpf(paciente.cpf)}
              preferencias={preferencias}
            />
            <LinhaDetalhe
              rotulo="Telefone"
              valor={paciente.telefone ? formatarTelefone(paciente.telefone) : 'Não informado'}
              preferencias={preferencias}
            />
            <LinhaDetalhe
              rotulo="Data de nascimento"
              valor={formatarDataBr(paciente.data_nascimento)}
              preferencias={preferencias}
            />
            <LinhaDetalhe
              rotulo="Endereço"
              valor={paciente.endereco?.trim() ? paciente.endereco : 'Não informado'}
              preferencias={preferencias}
            />
          </View>
        </Cartao>

        <Botao titulo="Editar dados" aoPressionar={iniciarEdicao} />
        <Botao
          titulo="Meus agendamentos"
          aoPressionar={() => router.push('/(app)/agendamentos')}
          variante="secundaria"
        />
        <Botao
          titulo="Acessibilidade"
          aoPressionar={() => router.push('/(app)/acessibilidade')}
          variante="secundaria"
        />

        <Cartao>
          <Text style={estilos.secaoTitulo} accessibilityRole="header">
            Privacidade
          </Text>
          <Text style={estilos.textoApoio}>
            Seus dados são usados para identificar você e organizar seus atendimentos no Consulta
            Fácil. As informações de saúde ficam restritas ao atendimento na unidade. Para dúvidas
            sobre seus dados, procure a unidade de saúde.
          </Text>
          <Text style={estilos.textoSuave}>Texto informativo. Não há configuração nesta tela.</Text>
        </Cartao>

        <Botao
          titulo="Sair da conta"
          aoPressionar={() => setConfirmandoSaida(true)}
          variante="perigo"
        />
      </>
    );
  }

  return (
    <>
      <Tela
        titulo="Meu perfil"
        subtitulo="Confira e atualize seus dados de contato."
        aoVoltar={() => router.back()}
      >
        {renderizarConteudo()}
      </Tela>

      <ModalConfirmacao
        visivel={confirmandoSaida}
        titulo="Sair da conta?"
        mensagem="Você precisará entrar novamente com e-mail e senha para acessar seus agendamentos."
        textoConfirmar="Sair"
        textoCancelar="Continuar no app"
        aoConfirmar={confirmarSaida}
        aoCancelar={() => {
          if (!saindo) setConfirmandoSaida(false);
        }}
        carregando={saindo}
        perigoso
      />
    </>
  );
}

function criarEstilos(preferencias: Preferencias) {
  const paleta = paletaAcessivel(preferencias);

  return StyleSheet.create({
    nome: {
      fontSize: fonteEscalada(fontes.tamanho.xl, preferencias),
      lineHeight: alturaEscalada(fontes.altura.xl, preferencias),
      fontWeight: fontes.peso.extra,
      color: paleta.texto,
    },
    email: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.sm, preferencias),
      color: paleta.textoSecundario,
    },
    dados: {
      marginTop: espacos.sm,
    },
    cpf: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.sm, preferencias),
      color: paleta.textoSecundario,
    },
    secaoTitulo: {
      fontSize: fonteEscalada(fontes.tamanho.lg, preferencias),
      lineHeight: alturaEscalada(fontes.altura.lg, preferencias),
      fontWeight: fontes.peso.forte,
      color: paleta.texto,
    },
    textoApoio: {
      fontSize: fonteEscalada(fontes.tamanho.sm, preferencias),
      lineHeight: alturaEscalada(fontes.altura.md, preferencias),
      color: paleta.textoSecundario,
    },
    textoSuave: {
      fontSize: fonteEscalada(fontes.tamanho.xs, preferencias),
      lineHeight: alturaEscalada(fontes.altura.xs, preferencias),
      color: paleta.textoSecundario,
    },
  });
}
