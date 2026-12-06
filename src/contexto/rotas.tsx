import { Redirect, Stack } from 'expo-router';
import type { ReactNode } from 'react';

import { TelaCarregando } from '../componentes/navegacao';
import { PERFIS, type Perfil } from '../servicos/autenticacao';
import { useAuth } from './AuthContext';

export function rotaInicialDoPerfil(perfil: Perfil) {
  if (perfil === PERFIS.PROFISSIONAL) return '/profissional/inicio';
  if (perfil === PERFIS.ADMIN) return '/admin/inicio';
  return '/paciente/inicio';
}

// Área de um perfil: sem sessão volta para o login; perfil errado vai para a área certa.
export function AreaProtegida({ perfil, children }: { perfil: Perfil; children?: ReactNode }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return <TelaCarregando />;
  if (!usuario) return <Redirect href="/login" />;
  if (usuario.perfil !== perfil) return <Redirect href={rotaInicialDoPerfil(usuario.perfil)} />;
  return <>{children}</>;
}

// Pilha das telas de uma área. As abas da barra inferior trocam sem animação, como na web.
export function PilhaDaArea({ abas }: { abas: string[] }) {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#ffffff' } }}>
      {abas.map((aba) => (
        <Stack.Screen key={aba} name={aba} options={{ animation: 'none' }} />
      ))}
    </Stack>
  );
}
