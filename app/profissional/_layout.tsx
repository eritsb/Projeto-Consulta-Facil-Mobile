import { AreaProtegida, PilhaDaArea } from '../../src/contexto/rotas';
import { ProfissionalProvider } from '../../src/contexto/ProfissionalContext';

export default function ProfissionalLayout() {
  return (
    <AreaProtegida perfil="profissional">
      <ProfissionalProvider>
        <PilhaDaArea abas={['inicio', 'agenda', 'horarios', 'consultas', 'perfil']} />
      </ProfissionalProvider>
    </AreaProtegida>
  );
}
