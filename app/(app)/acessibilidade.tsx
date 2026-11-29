import { PreferenciasProvider } from '../../src/acessibilidade/PreferenciasContext';
import { AcessibilidadeTela } from '../../src/telas/perfil/AcessibilidadeTela';

export default function AcessibilidadeRoute() {
  return (
    <PreferenciasProvider>
      <AcessibilidadeTela />
    </PreferenciasProvider>
  );
}
