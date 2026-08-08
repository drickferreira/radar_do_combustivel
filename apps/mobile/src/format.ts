export function formatDistance(meters?: number): string {
  if (meters == null || Number.isNaN(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatPrice(value?: number | null, unidade?: string | null): string {
  if (value == null || Number.isNaN(value)) return '—';
  const formatted = value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
  return unidade ? `${formatted}` : formatted;
}

export function formatScore(score?: number | null): string {
  if (score == null || Number.isNaN(score)) return '—';
  return score.toFixed(1);
}

export function formatCnpj(cnpj: string): string {
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length !== 14) return cnpj;
  return digits.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5',
  );
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = iso.slice(0, 10);
  const [y, m, day] = d.split('-');
  if (!y || !m || !day) return iso;
  return `${day}/${m}/${y}`;
}

export function scoreColor(score?: number | null): string {
  if (score == null) return '#A7C4B5';
  if (score >= 4) return '#2D9B6A';
  if (score >= 2.5) return '#C4A15C';
  return '#C45C5C';
}
