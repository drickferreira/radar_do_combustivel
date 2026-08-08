import type { PostoDetailDto } from '@radar/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchPosto } from '../src/api/postos';
import { PostoListItem } from '../src/components/PostoListItem';
import { useFavorites } from '../src/favorites';
import { colors, spacing } from '../src/theme';

export default function FavoritesScreen() {
  const router = useRouter();
  const favorites = useFavorites();
  const [items, setItems] = useState<PostoDetailDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (favorites.ids.length === 0) {
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const results = await Promise.all(
          favorites.ids.map(async (id) => {
            try {
              return await fetchPosto(id);
            } catch {
              return null;
            }
          }),
        );
        if (!cancelled) {
          setItems(results.filter((x): x is PostoDetailDto => x != null));
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('Não foi possível carregar os favoritos.');
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [favorites.ids]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {favorites.loading || loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : favorites.ids.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Nenhum favorito ainda</Text>
          <Text style={styles.emptyBody}>
            Toque em “Favoritar” no balão do mapa ou no detalhe do posto.
          </Text>
          <Pressable style={styles.btn} onPress={() => router.back()}>
            <Text style={styles.btnText}>Voltar ao mapa</Text>
          </Pressable>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <PostoListItem
              posto={item}
              onPress={(id) => router.push(`/posto/${id}`)}
            />
          )}
          ListHeaderComponent={
            <Text style={styles.header}>
              {items.length} favorito(s) neste aparelho
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  emptyTitle: {
    color: colors.textOnLight,
    fontSize: 18,
    fontWeight: '700',
  },
  emptyBody: {
    color: colors.textMutedOnLight,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  btn: {
    marginTop: 8,
    backgroundColor: colors.accentDim,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  btnText: {
    color: colors.text,
    fontWeight: '700',
  },
  error: {
    color: colors.danger,
    textAlign: 'center',
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    color: colors.textMutedOnLight,
    fontSize: 12,
  },
});
