import type { PostoSummaryDto } from '@radar/shared';
import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '../api/client';
import { fetchNearby, type NearbyQuery } from '../api/postos';
import {
  DEFAULT_NEARBY_LIMIT,
  DEFAULT_PRECO_PRODUTO,
  DEFAULT_RADIUS_METERS,
} from '../config';

export type NearbyState = {
  items: PostoSummaryDto[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

const DEBOUNCE_MS = 500;

export function useNearbyPostos(
  coords: { lat: number; lng: number } | null,
  options?: Partial<Pick<NearbyQuery, 'radiusMeters' | 'precoProduto' | 'limit'>> & {
    debounceMs?: number;
  },
): NearbyState {
  const [items, setItems] = useState<PostoSummaryDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const radiusMeters = options?.radiusMeters ?? DEFAULT_RADIUS_METERS;
  const precoProduto = options?.precoProduto ?? DEFAULT_PRECO_PRODUTO;
  const limit = options?.limit ?? DEFAULT_NEARBY_LIMIT;
  const debounceMs = options?.debounceMs ?? DEBOUNCE_MS;

  const refresh = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!coords) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      async function run() {
        setLoading(true);
        setError(null);
        try {
          const res = await fetchNearby({
            lat: coords!.lat,
            lng: coords!.lng,
            radiusMeters,
            limit,
            precoProduto,
          });
          if (!cancelled) {
            setItems(res.items);
            setLoading(false);
          }
        } catch (err) {
          if (!cancelled) {
            setItems([]);
            setError(
              err instanceof ApiError ? err.message : 'Erro ao carregar postos',
            );
            setLoading(false);
          }
        }
      }
      void run();
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [coords?.lat, coords?.lng, radiusMeters, precoProduto, limit, tick, debounceMs]);

  return { items, loading, error, refresh };
}
