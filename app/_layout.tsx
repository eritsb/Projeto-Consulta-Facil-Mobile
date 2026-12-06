import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TelaCarregando } from '../src/componentes/navegacao';
import { AuthProvider } from '../src/contexto/AuthContext';
import { TemaProvider } from '../src/tema/TemaContext';

export default function RootLayout() {
  // Mesma fonte da versão web (Plus Jakarta Sans). Se não carregar, o app segue com a fonte do sistema.
  const [fontesProntas, erroFontes] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  return (
    <SafeAreaProvider>
      <TemaProvider>
        {!fontesProntas && !erroFontes ? (
          <TelaCarregando />
        ) : (
          <AuthProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#ffffff' } }} />
          </AuthProvider>
        )}
      </TemaProvider>
    </SafeAreaProvider>
  );
}
