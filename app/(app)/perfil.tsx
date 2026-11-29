import { PreferenciasProvider } from '../../src/acessibilidade/PreferenciasContext';
import { PerfilTela } from '../../src/telas/perfil/PerfilTela';

export default function PerfilRoute() {
  return (
    <PreferenciasProvider>
      <PerfilTela />
    </PreferenciasProvider>
  );
}
