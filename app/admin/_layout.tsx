import { AreaProtegida, PilhaDaArea } from '../../src/contexto/rotas';

export default function AdminLayout() {
  return (
    <AreaProtegida perfil="admin">
      <PilhaDaArea abas={['inicio', 'clinicas', 'equipe', 'especialidades']} />
    </AreaProtegida>
  );
}
