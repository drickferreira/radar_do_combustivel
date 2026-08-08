import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { FavoritesProvider } from '../src/favorites';
import { CompareSelectionProvider } from '../src/hooks/useCompareSelection';
import { colors } from '../src/theme';

export default function RootLayout() {
  return (
    <FavoritesProvider>
      <CompareSelectionProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '600' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.surface },
          }}
        >
          <Stack.Screen
            name="index"
            options={{ title: 'Radar do Combustível' }}
          />
          <Stack.Screen
            name="search"
            options={{ title: 'Buscar postos', presentation: 'modal' }}
          />
          <Stack.Screen
            name="compare"
            options={{ title: 'Comparar postos' }}
          />
          <Stack.Screen
            name="favorites"
            options={{ title: 'Favoritos' }}
          />
          <Stack.Screen
            name="posto/[id]/index"
            options={{ title: 'Detalhe do posto' }}
          />
          <Stack.Screen
            name="posto/[id]/fiscalizacoes"
            options={{ title: 'Fiscalizações' }}
          />
        </Stack>
      </CompareSelectionProvider>
    </FavoritesProvider>
  );
}
