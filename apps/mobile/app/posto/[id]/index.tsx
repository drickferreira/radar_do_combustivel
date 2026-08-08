import type { PostoDetailDto } from '@radar/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '../../../src/api/client';
import { fetchPosto } from '../../../src/api/postos';
import { useFavorites } from '../../../src/favorites';
import {
  formatCnpj,
  formatDate,
  formatPrice,
  formatScore,
  scoreColor,
} from '../../../src/format';
import { useCompareSelection } from '../../../src/hooks/useCompareSelection';
import { openDirections } from '../../../src/navigation';
import { colors, spacing } from '../../../src/theme';

export default function PostoDetailScreen() {
  const router = useRouter();
  const compare = useCompareSelection();
  const favorites = useFavorites();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);

  const [posto, setPosto] = useState<PostoDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        const data = await fetchPosto(id);
        if (!cancelled) {
          setPosto(data);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setPosto(null);
          setError(err instanceof ApiError ? err.message : 'Erro ao carregar');
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  if (error || !posto) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? 'Posto não encontrado'}</Text>
      </View>
    );
  }

  const score = posto.scoreDetail?.score ?? posto.score;
  const qualidade = posto.qualidadeResumo;
  const infracoes = qualidade?.infracoesTotal ?? posto.scoreDetail?.infracoes2y ?? 0;
  const inCompare = compare.has(posto.id);
  const isFavorite = favorites.has(posto.id);
  const canNavigate = posto.latitude != null && posto.longitude != null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>{posto.razaoSocial}</Text>
      <Text style={styles.meta}>
        {[posto.bandeira, posto.municipio, posto.uf].filter(Boolean).join(' · ')}
      </Text>

      <View style={styles.actionsTop}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void favorites.toggle(posto.id)}
          style={styles.actionChip}
        >
          <Text style={styles.actionChipText}>
            {isFavorite ? '★ Favorito' : '☆ Favoritar'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => compare.toggle(posto.id)}
          style={styles.actionChip}
        >
          <Text style={styles.actionChipText}>
            {inCompare ? 'Na comparação' : 'Comparar'}
          </Text>
        </Pressable>
        {canNavigate ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void openDirections(
                posto.latitude!,
                posto.longitude!,
                posto.razaoSocial,
              )
            }
            style={styles.actionChipPrimary}
          >
            <Text style={styles.actionChipPrimaryText}>Como chegar</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.scoreRow}>
        <View style={[styles.scoreBox, { borderColor: scoreColor(score) }]}>
          <Text style={[styles.scoreValue, { color: scoreColor(score) }]}>
            {formatScore(score)}
          </Text>
          <Text style={styles.scoreLabel}>score / 5</Text>
        </View>
        <View style={styles.scoreInfo}>
          <Text style={styles.infoLine}>CNPJ {formatCnpj(posto.cnpj)}</Text>
          {posto.statusSigaf ? (
            <Text style={styles.infoLine}>Status {posto.statusSigaf}</Text>
          ) : null}
          {posto.scoreDetail ? (
            <Text style={styles.infoMuted}>
              Fórmula {posto.scoreDetail.formulaVersion} ·{' '}
              {posto.scoreDetail.infracoes2y} infração(ões) em 2 anos
            </Text>
          ) : null}
        </View>
      </View>

      <Section title="Fiscalização e qualidade">
        <Text style={styles.infoMuted}>
          Resumo dos últimos {qualidade?.janelaAnos ?? 5} anos (dados abertos ANP)
        </Text>
        <View style={styles.statsGrid}>
          <StatCard
            label="Fiscalizações"
            value={String(qualidade?.fiscalizacoes ?? 0)}
          />
          <StatCard
            label="Infrações"
            value={String(infracoes)}
            emphasize={infracoes > 0}
          />
          <StatCard
            label="Qualidade"
            value={String(qualidade?.infracoesQualidade ?? 0)}
            emphasize={(qualidade?.infracoesQualidade ?? 0) > 0}
          />
          <StatCard
            label="Quantidade"
            value={String(qualidade?.infracoesQuantidade ?? 0)}
            emphasize={(qualidade?.infracoesQuantidade ?? 0) > 0}
          />
          <StatCard
            label="Amostras"
            value={String(qualidade?.amostrasColetadas ?? 0)}
          />
          <StatCard
            label="Amostras NC"
            value={String(qualidade?.amostrasNaoConformes ?? 0)}
            emphasize={(qualidade?.amostrasNaoConformes ?? 0) > 0}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver fiscalizações e infrações"
          onPress={() => router.push(`/posto/${id}/fiscalizacoes`)}
          style={styles.fiscBtn}
        >
          <Text style={styles.fiscBtnText}>Ver fiscalizações e infrações</Text>
        </Pressable>

        <Text style={styles.disclaimer}>
          Resumo derivado de dados abertos ANP. Autuações podem não ser
          definitivas até o fim do processo sancionador. Não substitui o app
          oficial ANP com VC - Postos.
        </Text>
      </Section>

      <Section title="Endereço">
        <Text style={styles.bodyText}>
          {[posto.endereco, posto.complemento, posto.bairro, posto.cep]
            .filter(Boolean)
            .join(' · ') || '—'}
        </Text>
      </Section>

      <Section title="Preços (SHPC)">
        {posto.precos && posto.precos.length > 0 ? (
          posto.precos.map((p) => (
            <View key={p.produto} style={styles.row}>
              <Text style={styles.rowLabel}>{p.produto}</Text>
              <Text style={styles.rowValue}>
                {formatPrice(p.valorVenda)} · {formatDate(p.dataColeta)}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.bodyMuted}>Sem preço SHPC recente.</Text>
        )}
        <Text style={styles.disclaimer}>
          Preços da Série Histórica (SHPC/ANP). Amostragem LPC — não é cotação em
          tempo real de todos os postos.
        </Text>
      </Section>

      <Section title="Produtos cadastrados">
        {posto.produtos.length > 0 ? (
          posto.produtos.map((p) => (
            <Text key={p.produto} style={styles.bodyText}>
              · {p.produto}
              {p.qtdeBicos != null ? ` (${p.qtdeBicos} bicos)` : ''}
            </Text>
          ))
        ) : (
          <Text style={styles.bodyMuted}>Sem produtos no cadastro.</Text>
        )}
      </Section>
    </ScrollView>
  );
}

function StatCard({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <View style={[styles.statCard, emphasize && styles.statCardWarn]}>
      <Text style={[styles.statValue, emphasize && styles.statValueWarn]}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface,
  },
  error: {
    color: colors.danger,
    textAlign: 'center',
    fontSize: 15,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.textOnLight,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  meta: {
    color: colors.textMutedOnLight,
    fontSize: 14,
    marginTop: -8,
  },
  actionsTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderOnLight,
  },
  actionChipText: {
    color: colors.textOnLight,
    fontWeight: '600',
    fontSize: 13,
  },
  actionChipPrimary: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.accentDim,
  },
  actionChipPrimaryText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  scoreBox: {
    width: 88,
    height: 88,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  scoreValue: {
    fontSize: 28,
    fontWeight: '800',
  },
  scoreLabel: {
    fontSize: 11,
    color: colors.textMutedOnLight,
    marginTop: 2,
  },
  scoreInfo: {
    flex: 1,
    gap: 4,
  },
  infoLine: {
    color: colors.textOnLight,
    fontSize: 14,
    fontWeight: '500',
  },
  infoMuted: {
    color: colors.textMutedOnLight,
    fontSize: 12,
    lineHeight: 16,
  },
  section: {
    gap: 8,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderOnLight,
  },
  sectionTitle: {
    color: colors.textOnLight,
    fontSize: 15,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCard: {
    width: '31%',
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderOnLight,
  },
  statCardWarn: {
    backgroundColor: '#FFF1F1',
    borderColor: '#E8B4B4',
  },
  statValue: {
    color: colors.textOnLight,
    fontSize: 20,
    fontWeight: '800',
  },
  statValueWarn: {
    color: colors.danger,
  },
  statLabel: {
    color: colors.textMutedOnLight,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  fiscBtn: {
    marginTop: 4,
    backgroundColor: colors.bg,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  fiscBtnText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  bodyText: {
    color: colors.textOnLight,
    fontSize: 14,
    lineHeight: 20,
  },
  bodyMuted: {
    color: colors.textMutedOnLight,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 4,
  },
  rowLabel: {
    flex: 1,
    color: colors.textOnLight,
    fontSize: 14,
  },
  rowValue: {
    color: colors.accentDim,
    fontSize: 13,
    fontWeight: '600',
  },
  disclaimer: {
    marginTop: 4,
    color: colors.textMutedOnLight,
    fontSize: 11,
    lineHeight: 15,
    fontStyle: 'italic',
  },
});
