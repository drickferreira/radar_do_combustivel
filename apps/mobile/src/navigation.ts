import { Linking, Platform } from 'react-native';

/**
 * Abre o app de mapas nativo / chooser para rota até o posto.
 */
export async function openDirections(
  lat: number,
  lng: number,
  label?: string | null,
): Promise<void> {
  const name = encodeURIComponent(label?.trim() || 'Posto');
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${name}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${name})`;

  const can = await Linking.canOpenURL(url);
  if (!can && Platform.OS === 'android') {
    // Fallback Google Maps HTTP se geo: não estiver disponível
    await Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    );
    return;
  }

  await Linking.openURL(url);
}
