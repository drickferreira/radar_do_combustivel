import { SHPC_PRODUTOS, type PostoCompareItemDto } from '@radar/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '../src/api/client';
import { fetchCompare } from '../src/api/postos';
import {
  formatDistance,
  formatPrice,
  formatScore,
  scoreColor,
} from '../src/format';
import { COMPARE_MAX, useCompareSelection } from '../src/hooks/useCompareSelection';
import { useUserLocation } from '../src/hooks/useUserLocation';
import { colors, spacing } from '../src/theme';

export default function CompareScreen() {
  const router = useRouter();
  const compare = useCompareSelection();
  const location = useUserLocation();
  const [produto, setProduto] = useState<string>('GASOLINA');
  const [items, setItems] = useState<PostoCompareItemDto[]>([]);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (compare.ids.length < 2) {
      setItems([]);
      setError(null);
      setDisclaimer(null);
      return;
    }

    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchCompare({
          ids: compare.ids,
          produto,
          lat: location.loading ? undefined : location.coords.lat,
          lng: location.loading ? undefined : location.coords.lng,
        });
        if (!cancelled) {
          setItems(res.items);
          setDisclaimer(res.disclaimer);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setItems([]);
          setError(
            err instanceof ApiError ? err.message : 'Erro ao comparar postos',
          );
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    compare.ids,
    produto,
    location.loading,
    location.coords.lat,
    location.coords.lng,
  ]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Até {COMPARE_MAX} postos · {compare.count} selecionado(s)
        </Text>

        <Text style={styles.label}>Produto (SHPC)</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.produtos}
        >
          {SHPC_PRODUTOS.map((p) => (
            <Pressable
              key={p}
              onPress={() => setProduto(p)}
              style={[styles.chip, produto === p && styles.chipActive]}
            >
              <Text
                style={[styles.chipText, produto === p && styles.chipTextActive]}
              >
                {p}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {compare.count < 2 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Adicione pelo menos 2 postos</Text>
            <Text style={styles.emptyBody}>
              Use “Comparar” no mapa, na lista ou no detalhe. Depois volte aqui.
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => router.back()}
            >
              <Text style={styles.primaryBtnText}>Voltar ao mapa</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : (
          <View style={styles.cards}>
            {items.map((item) => (
              <View key={item.id} style={styles.card}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {item.razaoSocial}
                </Text>
                <Text style={styles.cardMeta} numberOfLines={1}>
                  {[item.bandeira, item.municipio, item.uf]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>

                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Score</Text>
                  <Text
                    style={[
                      styles.metricValue,
                      { color: scoreColor(item.score) },
                    ]}
                  >
                    {formatScore(item.score)}
                  </Text>
                </View>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Preço</Text>
                  <Text style={styles.metricValue}>
                    {item.preco
                      ? formatPrice(item.preco.valorVenda)
                      : 'Sem preço'}
                  </Text>
                </View>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Distância</Text>
                  <Text style={styles.metricValue}>
                    {formatDistance(item.distanciaMetros)}
                  </Text>
                </View>

                <Text style={styles.cardAddress} numberOfLines={2}>
                  {[item.endereco, item.bairro].filter(Boolean).join(' · ') ||
                    '—'}
                </Text>

                <View style={styles.cardActions}>
                  <Pressable
                    style={styles.secondaryBtn}
                    onPress={() => compare.remove(item.id)}
                  >
                    <Text style={styles.secondaryBtnText}>Remover</Text>
                  </Pressable>
                  <Pressable
                    style={styles.primaryBtnSmall}
                    onPress={() => router.push(`/posto/${item.id}`)}
                  >
                    <Text style={styles.primaryBtnText}>Detalhe</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {disclaimer ? (
          <Text style={styles.disclaimer}>{disclaimer}</Text>
        ) : null}

        {compare.count > 0 ? (
          <Pressable style={styles.clearBtn} onPress={() => compare.clear()}>
            <Text style={styles.clearBtnText}>Limpar comparação</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  hint: {
    color: colors.textMutedOnLight,
    fontSize: 13,
  },
  label: {
    color: colors.textOnLight,
    fontWeight: '700',
    fontSize: 14,
  },
  produtos: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderOnLight,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accentDim,
  },
  chipText: {
    color: colors.textOnLight,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.text,
  },
  emptyBox: {
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    gap: 10,
  },
  emptyTitle: {
    color: colors.textOnLight,
    fontSize: 17,
    fontWeight: '700',
  },
  emptyBody: {
    color: colors.textMutedOnLight,
    fontSize: 14,
    lineHeight: 20,
  },
  center: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
  cards: {
    gap: spacing.md,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.borderOnLight,
    borderRadius: 14,
    padding: spacing.md,
    gap: 6,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.textOnLight,
    fontSize: 16,
    fontWeight: '700',
  },
  cardMeta: {
    color: colors.textMutedOnLight,
    fontSize: 13,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  metricLabel: {
    color: colors.textMutedOnLight,
    fontSize: 13,
  },
  metricValue: {
    color: colors.textOnLight,
    fontSize: 14,
    fontWeight: '700',
  },
  cardAddress: {
    color: colors.textMutedOnLight,
    fontSize: 12,
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  secondaryBtnText: {
    color: colors.textOnLight,
    fontWeight: '600',
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: colors.accentDim,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnSmall: {
    flex: 1,
    backgroundColor: colors.accentDim,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: colors.text,
    fontWeight: '700',
  },
  disclaimer: {
    color: colors.textMutedOnLight,
    fontSize: 11,
    fontStyle: 'italic',
    lineHeight: 15,
  },
  clearBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  clearBtnText: {
    color: colors.danger,
    fontWeight: '600',
  },
});
