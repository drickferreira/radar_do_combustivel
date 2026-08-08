import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Centro de Duque de Caxias/RJ — fallback sem localização disponível. */
export const FALLBACK_COORDS = {
  lat: -22.7858,
  lng: -43.3117,
} as const;

export const DEFAULT_RADIUS_METERS = 5000;
export const DEFAULT_NEARBY_LIMIT = 50;
export const DEFAULT_PRECO_PRODUTO = 'GASOLINA';

/** Estilo OSM gratuito (OpenFreeMap / MapLibre). */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Base URL da API.
 *
 * Prioridade: `EXPO_PUBLIC_API_URL` → emulador Android `10.0.2.2` → `localhost`.
 * Em device físico, defina `EXPO_PUBLIC_API_URL` com o IP da LAN.
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/$/, '');
  }

  if (Platform.OS === 'android' && !Constants.isDevice) {
    return 'http://10.0.2.2:3000';
  }

  return 'http://localhost:3000';
}
