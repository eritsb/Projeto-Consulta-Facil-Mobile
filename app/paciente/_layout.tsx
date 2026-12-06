import { AreaProtegida, PilhaDaArea } from '../../src/contexto/rotas';
import { PacienteProvider } from '../../src/contexto/PacienteContext';

export default function PacienteLayout() {
  return (
    <AreaProtegida perfil="paciente">
      <PacienteProvider>
        <PilhaDaArea abas={['inicio', 'agendamentos', 'historico', 'perfil']} />
      </PacienteProvider>
    </AreaProtegida>
  );
}
