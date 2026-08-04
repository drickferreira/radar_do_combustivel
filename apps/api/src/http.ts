export function parseNumber(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw Object.assign(new Error(`Invalid ${name}`), { statusCode: 400 });
  }
  return n;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Aceita "1,2,3" ou [1,2,3]; retorna ids únicos > 0. */
export function parseIds(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    const ids = raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
    return ids.length ? [...new Set(ids)] : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ids = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    return ids.length ? [...new Set(ids)] : null;
  }
  return null;
}

export function isLatLngValid(lat: number, lng: number): boolean {
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}
