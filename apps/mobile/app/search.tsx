import type { PostoSummaryDto } from '@radar/shared';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '../src/api/client';
import { searchPostos } from '../src/api/postos';
import { PostoListItem } from '../src/components/PostoListItem';
import { colors, spacing } from '../src/theme';

export default function SearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [uf, setUf] = useState('');
  const [items, setItems] = useState<PostoSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const runSearch = useCallback(async () => {
    const query = q.trim();
    const ufValue = uf.trim().toUpperCase();
    if (!query && !ufValue) {
      setError('Informe razão social (q) e/ou UF.');
      return;
    }

    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const res = await searchPostos({
        q: query || undefined,
        uf: ufValue || undefined,
        limit: 50,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setItems([]);
      setTotal(0);
      setError(err instanceof ApiError ? err.message : 'Erro na busca');
    } finally {
      setLoading(false);
    }
  }, [q, uf]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.form}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Razão social"
          placeholderTextColor={colors.textMutedOnLight}
          autoCapitalize="characters"
          returnKeyType="search"
          onSubmitEditing={() => void runSearch()}
          style={styles.input}
        />
        <TextInput
          value={uf}
          onChangeText={setUf}
          placeholder="UF (ex.: DF)"
          placeholderTextColor={colors.textMutedOnLight}
          autoCapitalize="characters"
          maxLength={2}
          style={[styles.input, styles.uf]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void runSearch()}
          style={styles.submit}
        >
          <Text style={styles.submitText}>Buscar</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {searched && !loading && !error ? (
        <Text style={styles.meta}>
          {total} resultado(s){total > items.length ? ` · mostrando ${items.length}` : ''}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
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
          ListEmptyComponent={
            searched ? (
              <View style={styles.center}>
                <Text style={styles.empty}>Nenhum posto encontrado.</Text>
              </View>
            ) : (
              <View style={styles.center}>
                <Text style={styles.empty}>
                  Busque por UF, razão social ou ambos.
                </Text>
              </View>
            )
          }
          contentContainerStyle={items.length === 0 ? styles.emptyList : undefined}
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
  form: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.textOnLight,
    fontSize: 15,
  },
  uf: {
    flex: 0,
    width: 64,
    textAlign: 'center',
  },
  submit: {
    backgroundColor: colors.accentDim,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  submitText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  error: {
    color: colors.danger,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    fontSize: 13,
  },
  meta: {
    color: colors.textMutedOnLight,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    fontSize: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  empty: {
    color: colors.textMutedOnLight,
    textAlign: 'center',
    fontSize: 15,
  },
  emptyList: {
    flexGrow: 1,
  },
});
