import { Redirect, Stack } from 'expo-router';

import { TelaCarregando } from '../../src/componentes/navegacao';
import { useAuth } from '../../src/contexto/AuthContext';
import { rotaInicialDoPerfil } from '../../src/contexto/rotas';

export default function AuthLayout() {
  const { usuario, carregando } = useAuth();
  if (carregando) return <TelaCarregando />;
  // Já entrou: vai direto para a área do perfil
  if (usuario) return <Redirect href={rotaInicialDoPerfil(usuario.perfil)} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f4fbfb' } }} />;
}
