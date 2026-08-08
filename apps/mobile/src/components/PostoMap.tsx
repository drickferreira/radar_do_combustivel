import type { PostoSummaryDto } from '@radar/shared';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { MAP_STYLE_URL } from '../config';
import { useFavorites } from '../favorites';
import { formatScore, scoreColor } from '../format';
import { useCompareSelection } from '../hooks/useCompareSelection';
import { openDirections } from '../navigation';
import { colors, spacing } from '../theme';

type Props = {
  coords: { lat: number; lng: number };
  postos: PostoSummaryDto[];
  onSelectPosto: (id: number) => void;
  onViewportChange: (coords: { lat: number; lng: number }) => void;
};

function scoreBand(score?: number | null): 'high' | 'mid' | 'low' | 'none' {
  if (score == null) return 'none';
  if (score >= 4) return 'high';
  if (score >= 2.5) return 'mid';
  return 'low';
}

function formatAddress(posto: PostoSummaryDto): string {
  return (
    [posto.endereco, posto.bairro, posto.municipio, posto.uf]
      .filter(Boolean)
      .join(' · ') || 'Endereço não informado'
  );
}

function toFeatureCollection(postos: PostoSummaryDto[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: postos
      .filter((p) => p.latitude != null && p.longitude != null)
      .map((p) => ({
        type: 'Feature' as const,
        id: p.id,
        geometry: {
          type: 'Point' as const,
          coordinates: [p.longitude!, p.latitude!],
        },
        properties: {
          id: p.id,
          razaoSocial: p.razaoSocial,
          score: p.score ?? null,
          scoreBand: scoreBand(p.score),
        },
      })),
  };
}

function parsePostoId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw);
  return null;
}

export function PostoMap({
  coords,
  postos,
  onSelectPosto,
  onViewportChange,
}: Props) {
  const compare = useCompareSelection();
  const favorites = useFavorites();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const data = useMemo(() => toFeatureCollection(postos), [postos]);

  const selected = useMemo(
    () => postos.find((p) => p.id === selectedId) ?? null,
    [postos, selectedId],
  );

  useEffect(() => {
    if (selectedId != null && !postos.some((p) => p.id === selectedId)) {
      setSelectedId(null);
    }
  }, [postos, selectedId]);

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webFallback}>
        <Text style={styles.webText}>
          O mapa MapLibre roda no Android/iOS com development build. Use a aba
          Lista no web.
        </Text>
      </View>
    );
  }

  const inCompare = selected ? compare.has(selected.id) : false;
  const isFavorite = selected ? favorites.has(selected.id) : false;
  const canNavigate =
    selected?.latitude != null && selected?.longitude != null;

  return (
    <View style={styles.container}>
      <Map
        style={styles.map}
        mapStyle={MAP_STYLE_URL}
        attributionPosition={{ bottom: 8, right: 8 }}
        logo={false}
        compass
        compassPosition={{ top: 12, right: 12 }}
        onRegionDidChange={(event) => {
          if (!event.nativeEvent.userInteraction) return;
          const [lng, lat] = event.nativeEvent.center;
          onViewportChange({ lat, lng });
        }}
      >
        <Camera
          key={`${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}`}
          initialViewState={{
            center: [coords.lng, coords.lat],
            zoom: 13,
          }}
        />
        <UserLocation />
        <GeoJSONSource
          id="postos"
          data={data}
          hitbox={{ top: 24, right: 24, bottom: 24, left: 24 }}
          onPress={(event) => {
            event.stopPropagation();
            const feature = event.nativeEvent.features?.[0];
            const id = parsePostoId(feature?.properties?.id);
            if (id != null) setSelectedId(id);
          }}
        >
          <Layer
            id="postos-circles"
            type="circle"
            paint={{
              'circle-radius': 11,
              'circle-color': [
                'match',
                ['get', 'scoreBand'],
                'high',
                colors.scoreHigh,
                'mid',
                colors.scoreMid,
                'low',
                colors.scoreLow,
                colors.textMutedOnLight,
              ],
              'circle-stroke-width': 2,
              'circle-stroke-color': '#FFFFFF',
              'circle-opacity': 0.95,
            }}
          />
        </GeoJSONSource>
      </Map>

      <View style={styles.legend}>
        <LegendItem color={colors.scoreHigh} label="4–5" />
        <LegendItem color={colors.scoreMid} label="2,5–3,9" />
        <LegendItem color={colors.scoreLow} label="0–2,4" />
        <LegendItem color={colors.textMutedOnLight} label="Sem nota" />
      </View>

      {selected ? (
        <View style={styles.balloonWrap} pointerEvents="box-none">
          <View style={styles.balloon}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              onPress={() => setSelectedId(null)}
              style={styles.closeBtn}
              hitSlop={8}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>

            <Text style={styles.balloonTitle} numberOfLines={2}>
              {selected.razaoSocial}
            </Text>

            <View style={styles.balloonMeta}>
              <View
                style={[
                  styles.scorePill,
                  { borderColor: scoreColor(selected.score) },
                ]}
              >
                <Text
                  style={[
                    styles.scoreText,
                    { color: scoreColor(selected.score) },
                  ]}
                >
                  {formatScore(selected.score)}
                </Text>
              </View>
              {selected.bandeira ? (
                <Text style={styles.bandeira} numberOfLines={1}>
                  {selected.bandeira}
                </Text>
              ) : null}
            </View>

            <Text style={styles.address} numberOfLines={3}>
              {formatAddress(selected)}
            </Text>

            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => void favorites.toggle(selected.id)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>
                  {isFavorite ? '★ Favorito' : '☆ Favoritar'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => compare.toggle(selected.id)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>
                  {inCompare ? 'Remover' : 'Comparar'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.actionRow}>
              {canNavigate ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void openDirections(
                      selected.latitude!,
                      selected.longitude!,
                      selected.razaoSocial,
                    )
                  }
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Como chegar</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Abrir detalhes do posto"
                onPress={() => onSelectPosto(selected.id)}
                style={styles.detailsBtn}
              >
                <Text style={styles.detailsText}>Detalhes</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.balloonTip} />
        </View>
      ) : null}
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  webFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.bgMuted,
  },
  webText: {
    color: colors.textMuted,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
  },
  legend: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    maxWidth: 250,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(11, 31, 23, 0.88)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.text,
  },
  legendText: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '600',
  },
  balloonWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    alignItems: 'center',
  },
  balloon: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderOnLight,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  balloonTip: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.surface,
  },
  closeBtn: {
    position: 'absolute',
    top: 6,
    right: 10,
    zIndex: 2,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: colors.textMutedOnLight,
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '400',
  },
  balloonTitle: {
    color: colors.textOnLight,
    fontSize: 16,
    fontWeight: '700',
    paddingRight: 28,
    marginBottom: 8,
  },
  balloonMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  scorePill: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  scoreText: {
    fontSize: 14,
    fontWeight: '700',
  },
  bandeira: {
    flex: 1,
    color: colors.textMutedOnLight,
    fontSize: 13,
    fontWeight: '500',
  },
  address: {
    color: colors.textMutedOnLight,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderOnLight,
  },
  secondaryBtnText: {
    color: colors.textOnLight,
    fontWeight: '600',
    fontSize: 13,
  },
  detailsBtn: {
    flex: 1,
    backgroundColor: colors.accentDim,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  detailsText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
});
