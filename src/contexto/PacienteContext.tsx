// Dados do paciente logado, compartilhados pelas telas da área do paciente.
// Mesma lógica do App.jsx da versão web: cadastro, catálogo e consultas vêm da API.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useCarregarAoAbrir } from '../componentes/useCarregarAoAbrir';

import type { Usuario } from '../servicos/autenticacao';
import { carregarCatalogo, criarAgendamento, especialidadesDoCatalogo, type Catalogo, type Id } from '../servicos/catalogo';
import { dataDeHoje, horaAgora } from '../servicos/datas';
import {
  avisarConsultaAgendada,
  avisarConsultaCancelada,
  avisarConsultaReagendada,
  sincronizarLembretes,
} from '../servicos/lembretes';
import {
  cancelarAgendamento,
  carregarConsultasPaciente,
  carregarPaciente,
  dataHoraConsulta,
  descobrirIdPaciente,
  reagendarConsulta,
  type ConsultaPaciente,
  type Paciente,
} from '../servicos/paciente';
import { useAuth } from './AuthContext';

export type EstadoCarga = 'carregando' | 'erro' | 'ok';

export type UsuarioPaciente = Usuario & {
  idPaciente?: number;
  telefone?: string;
  dataNascimento?: string;
};

type ContextoPaciente = {
  usuario: UsuarioPaciente;
  paciente: Paciente | null;
  setPaciente: (p: Paciente) => void;
  catalogo: Catalogo | null;
  consultas: ConsultaPaciente[];
  consultasAgendadas: ConsultaPaciente[];
  consultasHistorico: ConsultaPaciente[];
  especialidades: ReturnType<typeof especialidadesDoCatalogo>;
  estado: EstadoCarga;
  erro: string;
  tentarNovamente: () => void;
  recarregarConsultas: () => Promise<ConsultaPaciente[]>;
  consultaPorId: (id: string) => ConsultaPaciente | undefined;
  agendar: (dados: { idProfissional: Id | null; idDisponibilidade: Id; idTriagem?: Id | null }) => Promise<ConsultaPaciente | null>;
  cancelar: (consulta: ConsultaPaciente) => Promise<void>;
  reagendar: (consulta: ConsultaPaciente, idDisponibilidade: Id) => Promise<void>;
};

const Contexto = createContext<ContextoPaciente | null>(null);

const statusDe = (c: ConsultaPaciente) => String(c.status || '').trim().toLowerCase();

export function PacienteProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth() as { usuario: Usuario };
  const token = usuario.token;

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [consultas, setConsultas] = useState<ConsultaPaciente[]>([]);
  const [estado, setEstado] = useState<EstadoCarga>('carregando');
  const [erro, setErro] = useState('');
  // Vira true quando o paciente permite notificações; reprograma os lembretes na hora
  const [avisosPermitidos, setAvisosPermitidos] = useState(false);
  const liberarAvisos = useCallback((permitido: boolean) => {
    if (permitido) setAvisosPermitidos(true);
  }, []);

  const carregarSessao = useCallback(async (u: Usuario) => {
    setEstado('carregando');
    setErro('');
    try {
      const id = await descobrirIdPaciente(u);
      const [cadastro, cat] = await Promise.all([
        carregarPaciente(id, u.token).catch(() => null),
        carregarCatalogo(u.token),
      ]);
      setPaciente(cadastro ?? { id, cadastro: null, nome: '', email: '', telefone: '', dataNascimento: '' });
      setCatalogo(cat);
      setConsultas(await carregarConsultasPaciente(id, u.token, cat));
      setEstado('ok');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar seus dados.');
      setEstado('erro');
    }
  }, []);

  const carregarInicial = useCallback(() => carregarSessao(usuario), [usuario, carregarSessao]);
  useCarregarAoAbrir(carregarInicial);

  const recarregarConsultas = useCallback(async () => {
    if (!paciente) return [];
    const lista = await carregarConsultasPaciente(paciente.id, token, catalogo ?? undefined);
    setConsultas(lista);
    return lista;
  }, [paciente, token, catalogo]);

  const usuarioPaciente = useMemo<UsuarioPaciente>(() => {
    if (!paciente) return usuario;
    return {
      ...usuario,
      idPaciente: paciente.id,
      nome: paciente.nome || usuario.nome,
      email: paciente.email || usuario.email,
      telefone: paciente.telefone || usuario.telefone,
      dataNascimento: paciente.dataNascimento || usuario.dataNascimento,
    };
  }, [usuario, paciente]);

  const especialidades = useMemo(
    () => (catalogo ? especialidadesDoCatalogo(catalogo, dataDeHoje(), horaAgora()) : []),
    [catalogo],
  );

  const { consultasAgendadas, consultasHistorico } = useMemo(() => {
    const agora = new Date();
    const agendadas: ConsultaPaciente[] = [];
    const historico: ConsultaPaciente[] = [];
    consultas.forEach((c) => {
      const status = statusDe(c);
      const data = dataHoraConsulta(c);
      if (status !== 'cancelado' && status !== 'realizado' && data !== null && data >= agora) agendadas.push(c);
      if (status === 'cancelado' || status === 'realizado' || (data !== null && data < agora)) historico.push(c);
    });
    return { consultasAgendadas: agendadas, consultasHistorico: historico };
  }, [consultas]);

  // Lembretes no celular (24 h e 1 h antes) acompanham a lista de consultas agendadas
  useEffect(() => {
    if (estado === 'ok') sincronizarLembretes(consultasAgendadas);
  }, [estado, consultasAgendadas, avisosPermitidos]);

  const consultaPorId = useCallback((id: string) => consultas.find((c) => String(c.id) === String(id)), [consultas]);

  const agendar = useCallback(
    async ({ idProfissional, idDisponibilidade, idTriagem }: { idProfissional: Id | null; idDisponibilidade: Id; idTriagem?: Id | null }) => {
      if (!paciente) throw new Error('Seus dados ainda não foram carregados.');
      await criarAgendamento({ idPaciente: paciente.id, idProfissional, idDisponibilidade, idTriagem }, token);
      const lista = await recarregarConsultas();
      const criada =
        lista.find(
          (c) =>
            String(c.idDisponibilidade) === String(idDisponibilidade) &&
            String(c.idProfissional) === String(idProfissional) &&
            c.statusApi !== 'CANCELADO',
        ) ?? null;
      avisarConsultaAgendada(criada).then(liberarAvisos);
      return criada;
    },
    [paciente, token, recarregarConsultas, liberarAvisos],
  );

  const cancelar = useCallback(
    async (consulta: ConsultaPaciente) => {
      await cancelarAgendamento(consulta.id, token);
      avisarConsultaCancelada(consulta).then(liberarAvisos);
      await recarregarConsultas();
    },
    [token, recarregarConsultas, liberarAvisos],
  );

  const reagendar = useCallback(
    async (consulta: ConsultaPaciente, idDisponibilidade: Id) => {
      if (!paciente) throw new Error('Seus dados ainda não foram carregados.');
      await reagendarConsulta(consulta, idDisponibilidade, paciente.id, token);
      const lista = await recarregarConsultas();
      avisarConsultaReagendada(
        lista.find((c) => String(c.idDisponibilidade) === String(idDisponibilidade) && c.statusApi !== 'CANCELADO') ?? null,
      ).then(liberarAvisos);
    },
    [paciente, token, recarregarConsultas, liberarAvisos],
  );

  const valor: ContextoPaciente = {
    usuario: usuarioPaciente,
    paciente,
    setPaciente,
    catalogo,
    consultas,
    consultasAgendadas,
    consultasHistorico,
    especialidades,
    estado,
    erro,
    tentarNovamente: () => carregarSessao(usuario),
    recarregarConsultas,
    consultaPorId,
    agendar,
    cancelar,
    reagendar,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePaciente(): ContextoPaciente {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('usePaciente deve ser usado dentro de PacienteProvider.');
  return contexto;
}
