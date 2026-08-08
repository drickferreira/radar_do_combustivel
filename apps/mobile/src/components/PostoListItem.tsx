import type { PostoSummaryDto } from '@radar/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  formatDistance,
  formatPrice,
  formatScore,
  scoreColor,
} from '../format';
import { colors, spacing } from '../theme';

type Props = {
  posto: PostoSummaryDto;
  onPress: (id: number) => void;
};

export function PostoListItem({ posto, onPress }: Props) {
  const score = posto.score;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Posto ${posto.razaoSocial}`}
      onPress={() => onPress(posto.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.main}>
        <Text style={styles.title} numberOfLines={2}>
          {posto.razaoSocial}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {[posto.bandeira, posto.bairro, posto.municipio, posto.uf]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {posto.preco ? (
          <Text style={styles.price}>
            {formatPrice(posto.preco.valorVenda)} · {posto.preco.produto}
          </Text>
        ) : null}
      </View>
      <View style={styles.side}>
        <Text style={styles.distance}>{formatDistance(posto.distanciaMetros)}</Text>
        <View style={[styles.scorePill, { borderColor: scoreColor(score) }]}>
          <Text style={[styles.scoreText, { color: scoreColor(score) }]}>
            {formatScore(score)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderOnLight,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  main: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: colors.textOnLight,
    fontSize: 16,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMutedOnLight,
    fontSize: 13,
  },
  price: {
    color: colors.accentDim,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  side: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    minWidth: 64,
  },
  distance: {
    color: colors.textMutedOnLight,
    fontSize: 12,
    fontWeight: '500',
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
});
