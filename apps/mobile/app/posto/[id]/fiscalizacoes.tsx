import type { FiscalizacaoDto } from '@radar/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '../../../src/api/client';
import { fetchFiscalizacoes } from '../../../src/api/postos';
import { formatDate } from '../../../src/format';
import { colors, spacing } from '../../../src/theme';

type Filter = 'todas' | 'infracoes';

export default function FiscalizacoesScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);

  const [items, setItems] = useState<FiscalizacaoDto[]>([]);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('todas');

  useEffect(() => {
    if (!Number.isFinite(id) || id <= 0) {
      setError('ID inválido');
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchFiscalizacoes(id);
        if (!cancelled) {
          setItems(data.items);
          setDisclaimer(data.disclaimer);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setItems([]);
          setError(
            err instanceof ApiError ? err.message : 'Erro ao carregar fiscalizações',
          );
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const visible = useMemo(
    () =>
      filter === 'infracoes' ? items.filter((item) => item.isInfracao) : items,
    [filter, items],
  );

  const infracoesCount = useMemo(
    () => items.filter((item) => item.isInfracao).length,
    [items],
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.summary}>
          {items.length} registro(s) · {infracoesCount} infração(ões)
        </Text>
        <View style={styles.filters}>
          <FilterChip
            label="Todas"
            active={filter === 'todas'}
            onPress={() => setFilter('todas')}
          />
          <FilterChip
            label="Só infrações"
            active={filter === 'infracoes'}
            onPress={() => setFilter('infracoes')}
          />
        </View>
        {disclaimer ? <Text style={styles.disclaimer}>{disclaimer}</Text> : null}
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={
          visible.length === 0 ? styles.emptyList : styles.list
        }
        renderItem={({ item }) => <FiscalizacaoRow item={item} />}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={styles.empty}>
              {filter === 'infracoes'
                ? 'Nenhuma infração neste histórico.'
                : 'Nenhuma fiscalização encontrada.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function FiscalizacaoRow({ item }: { item: FiscalizacaoDto }) {
  return (
    <View style={[styles.row, item.isInfracao && styles.rowInfracao]}>
      <View style={styles.rowTop}>
        <Text style={styles.rowDate}>{formatDate(item.dataDf)}</Text>
        {item.isInfracao ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Infração</Text>
          </View>
        ) : (
          <View style={styles.badgeOk}>
            <Text style={styles.badgeOkText}>Sem infração</Text>
          </View>
        )}
      </View>
      <Text style={styles.rowTitle}>
        {item.procedimento ?? 'Procedimento não informado'}
      </Text>
      {item.segmento ? (
        <Text style={styles.rowMeta}>{item.segmento}</Text>
      ) : null}
      {item.resultado ? (
        <Text style={styles.rowResult}>{item.resultado}</Text>
      ) : null}
      {item.numeroDocumento ? (
        <Text style={styles.rowDoc}>Doc. {item.numeroDocumento}</Text>
      ) : null}
    </View>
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
  },
  error: {
    color: colors.danger,
    textAlign: 'center',
    fontSize: 15,
  },
  header: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
  },
  summary: {
    color: colors.textMuted,
    fontSize: 12,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accentDim,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.text,
  },
  disclaimer: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
    fontStyle: 'italic',
  },
  list: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyList: {
    flexGrow: 1,
  },
  empty: {
    color: colors.textMutedOnLight,
    textAlign: 'center',
    fontSize: 15,
  },
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderOnLight,
    borderRadius: 12,
    padding: spacing.md,
    gap: 4,
    marginBottom: spacing.sm,
  },
  rowInfracao: {
    borderColor: '#E8B4B4',
    backgroundColor: '#FFF8F8',
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  rowDate: {
    color: colors.textMutedOnLight,
    fontSize: 12,
    fontWeight: '600',
  },
  badge: {
    backgroundColor: colors.danger,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  badgeOk: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeOkText: {
    color: colors.textMutedOnLight,
    fontSize: 11,
    fontWeight: '600',
  },
  rowTitle: {
    color: colors.textOnLight,
    fontSize: 15,
    fontWeight: '700',
  },
  rowMeta: {
    color: colors.textMutedOnLight,
    fontSize: 13,
  },
  rowResult: {
    color: colors.textOnLight,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  rowDoc: {
    color: colors.textMutedOnLight,
    fontSize: 12,
    marginTop: 2,
  },
});
