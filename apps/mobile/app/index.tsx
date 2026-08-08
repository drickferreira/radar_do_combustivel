import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PostoListItem } from '../src/components/PostoListItem';
import { PostoMap } from '../src/components/PostoMap';
import { getApiBaseUrl } from '../src/config';
import { COMPARE_MAX, useCompareSelection } from '../src/hooks/useCompareSelection';
import { useNearbyPostos } from '../src/hooks/useNearbyPostos';
import { useUserLocation } from '../src/hooks/useUserLocation';
import { colors, spacing } from '../src/theme';

type Mode = 'mapa' | 'lista';

export default function HomeScreen() {
  const router = useRouter();
  const compare = useCompareSelection();
  const [mode, setMode] = useState<Mode>('mapa');
  const location = useUserLocation();
  const [searchCoords, setSearchCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const nearby = useNearbyPostos(searchCoords);

  useEffect(() => {
    if (!location.loading && searchCoords == null) {
      setSearchCoords(location.coords);
    }
  }, [location.loading, location.coords, searchCoords]);

  const subtitle = useMemo(() => {
    if (location.loading) return 'Obtendo localização…';
    if (nearby.loading) return 'Carregando postos…';
    if (nearby.error) return nearby.error;
    if (nearby.items.length === 0) {
      return 'Nenhum posto neste raio — mova o mapa ou amplie a busca.';
    }
    const base = `${nearby.items.length} posto(s) · ${getApiBaseUrl()}`;
    if (location.usingFallback) return `${base} · fallback Duque de Caxias`;
    return base;
  }, [
    location.loading,
    location.usingFallback,
    nearby.loading,
    nearby.error,
    nearby.items.length,
  ]);

  function openPosto(id: number) {
    router.push(`/posto/${id}`);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.toolbar}>
        <View style={styles.segment}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMode('mapa')}
            style={[styles.segmentBtn, mode === 'mapa' && styles.segmentActive]}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'mapa' && styles.segmentTextActive,
              ]}
            >
              Mapa
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMode('lista')}
            style={[styles.segmentBtn, mode === 'lista' && styles.segmentActive]}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'lista' && styles.segmentTextActive,
              ]}
            >
              Lista
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Favoritos"
          onPress={() => router.push('/favorites')}
          style={styles.searchBtn}
        >
          <Text style={styles.searchBtnText}>★</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buscar postos"
          onPress={() => router.push('/search')}
          style={styles.searchBtn}
        >
          <Text style={styles.searchBtnText}>Buscar</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle} numberOfLines={2}>
        {subtitle}
      </Text>

      {nearby.error && !nearby.loading ? (
        <Pressable
          onPress={() => {
            location.refresh();
            nearby.refresh();
          }}
          style={styles.retry}
        >
          <Text style={styles.retryText}>Tocar para tentar de novo</Text>
        </Pressable>
      ) : null}

      <View style={styles.body}>
        {location.loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : mode === 'mapa' ? (
          <View style={styles.mapWrap}>
            <PostoMap
              coords={location.coords}
              postos={nearby.items}
              onSelectPosto={openPosto}
              onViewportChange={setSearchCoords}
            />
            {nearby.loading ? (
              <View style={styles.mapLoading}>
                <ActivityIndicator color={colors.text} />
              </View>
            ) : null}
            {!nearby.loading && nearby.items.length === 0 && !nearby.error ? (
              <View style={styles.mapEmpty}>
                <Text style={styles.mapEmptyText}>
                  Nenhum posto neste raio. Arraste o mapa para outra região.
                </Text>
              </View>
            ) : null}
          </View>
        ) : nearby.loading && nearby.items.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : (
          <FlatList
            data={nearby.items}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <PostoListItem posto={item} onPress={openPosto} />
            )}
            ListEmptyComponent={
              <View style={styles.center}>
                <Text style={styles.empty}>
                  {nearby.error
                    ? 'Não foi possível carregar postos.'
                    : 'Nenhum posto neste raio. Volte ao mapa e explore outra área.'}
                </Text>
              </View>
            }
            contentContainerStyle={
              nearby.items.length === 0 ? styles.emptyList : undefined
            }
          />
        )}
      </View>

      {compare.count > 0 ? (
        <View style={styles.compareBar}>
          <Text style={styles.compareBarText}>
            Comparar ({compare.count}/{COMPARE_MAX})
          </Text>
          <View style={styles.compareBarActions}>
            <Pressable onPress={() => compare.clear()} style={styles.compareClear}>
              <Text style={styles.compareClearText}>Limpar</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/compare')}
              style={styles.compareGo}
            >
              <Text style={styles.compareGoText}>
                {compare.count >= 2 ? 'Abrir' : 'Ver'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.bg,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.bgMuted,
    borderRadius: 10,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  segmentActive: {
    backgroundColor: colors.accentDim,
  },
  segmentText: {
    color: colors.textMuted,
    fontWeight: '600',
    fontSize: 14,
  },
  segmentTextActive: {
    color: colors.text,
  },
  searchBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchBtnText: {
    color: colors.text,
    fontWeight: '600',
    fontSize: 14,
  },
  subtitle: {
    backgroundColor: colors.bg,
    color: colors.textMuted,
    fontSize: 12,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    paddingTop: 6,
  },
  retry: {
    backgroundColor: colors.warning,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
  },
  retryText: {
    color: colors.bg,
    fontWeight: '600',
    fontSize: 13,
    textAlign: 'center',
  },
  body: {
    flex: 1,
  },
  mapWrap: {
    flex: 1,
  },
  mapLoading: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(11, 31, 23, 0.75)',
    padding: 10,
    borderRadius: 20,
  },
  mapEmpty: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: 'rgba(11, 31, 23, 0.88)',
    borderRadius: 12,
    padding: 12,
  },
  mapEmptyText: {
    color: colors.text,
    textAlign: 'center',
    fontSize: 13,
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
  compareBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  compareBarText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  compareBarActions: {
    flexDirection: 'row',
    gap: 8,
  },
  compareClear: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  compareClearText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  compareGo: {
    backgroundColor: colors.accentDim,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  compareGoText: {
    color: colors.text,
    fontWeight: '700',
  },
});
