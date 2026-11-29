import { Stack } from 'expo-router';

import { PreferenciasProvider } from '../../../src/acessibilidade/PreferenciasContext';

export default function AgendamentosLayout() {
  return (
    <PreferenciasProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </PreferenciasProvider>
  );
}
