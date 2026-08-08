import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { FALLBACK_COORDS } from '../config';

const LOCATION_TIMEOUT_MS = 8000;

export type UserCoords = {
  lat: number;
  lng: number;
};

export type LocationState = {
  coords: UserCoords;
  loading: boolean;
  error: string | null;
  usingFallback: boolean;
  refresh: () => void;
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout após ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function useUserLocation(): LocationState {
  const [coords, setCoords] = useState<UserCoords>(FALLBACK_COORDS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(true);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) {
            setCoords(FALLBACK_COORDS);
            setUsingFallback(true);
            setError(
              'Permissão de localização negada — usando Duque de Caxias.',
            );
            setLoading(false);
          }
          return;
        }

        const position = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          LOCATION_TIMEOUT_MS,
        );

        if (!cancelled) {
          setCoords({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          setUsingFallback(false);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setCoords(FALLBACK_COORDS);
          setUsingFallback(true);
          setError(
            err instanceof Error
              ? `${err.message} — usando Duque de Caxias.`
              : 'Falha ao obter localização — usando Duque de Caxias.',
          );
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  return { coords, loading, error, usingFallback, refresh };
}
