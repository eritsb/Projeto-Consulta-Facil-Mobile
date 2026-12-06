import { Redirect } from 'expo-router';

import { TelaCarregando } from '../src/componentes/navegacao';
import { useAuth } from '../src/contexto/AuthContext';
import { rotaInicialDoPerfil } from '../src/contexto/rotas';

// Decide a primeira tela: boas-vindas (sem sessão) ou o início do perfil logado.
export default function Entrada() {
  const { usuario, carregando } = useAuth();
  if (carregando) return <TelaCarregando />;
  if (!usuario) return <Redirect href="/boas-vindas" />;
  return <Redirect href={rotaInicialDoPerfil(usuario.perfil)} />;
}
