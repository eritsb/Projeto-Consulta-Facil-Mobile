import { Stack } from 'expo-router';

import { TriagemProvider } from '../../../src/telas/triagem/contexto';

export default function TriagemLayout() {
  return (
    <TriagemProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </TriagemProvider>
  );
}
