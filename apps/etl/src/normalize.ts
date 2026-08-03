import type { AnpCombustivelItem, AnpProduto, PostoRecord } from '@radar/shared';

export function digitsOnly(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

export function emptyToNull(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  return v.length > 0 ? v : null;
}

/** Converte data BR `DD/MM/YYYY` para `YYYY-MM-DD` (ou null). */
export function parseBrDate(value: string | null | undefined): string | null {
  const v = emptyToNull(value);
  if (!v) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  return `${yyyy}-${mm}-${dd}`;
}

export function parseCoord(value: string | null | undefined): number | null {
  const v = emptyToNull(value);
  if (!v) return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function normalizeProduto(p: AnpProduto): AnpProduto {
  return {
    produto: p.produto?.trim() || 'DESCONHECIDO',
    tancagem: p.tancagem ?? null,
    unidMedidaTancagem: emptyToNull(p.unidMedidaTancagem),
    qtdeBicos: p.qtdeBicos ?? null,
  };
}

export function normalizeAnpItem(item: AnpCombustivelItem): PostoRecord | null {
  const cnpj = digitsOnly(item.cnpj);
  if (cnpj.length !== 14) return null;

  const razaoSocial = emptyToNull(item.razaoSocial);
  const uf = emptyToNull(item.uf)?.toUpperCase();
  const municipio = emptyToNull(item.municipio);
  if (!razaoSocial || !uf || !municipio) return null;

  return {
    codigoSimp: emptyToNull(item.codigoSIMP),
    cnpj,
    autorizacao: emptyToNull(item.autorizacao),
    razaoSocial,
    endereco: emptyToNull(item.endereco),
    complemento: emptyToNull(item.complemento),
    bairro: emptyToNull(item.bairro),
    cep: digitsOnly(item.cep) || null,
    uf,
    municipio,
    bandeira: emptyToNull(item.distribuidora),
    dataPublicacao: parseBrDate(item.dataPublicacao),
    dataVinculacao: parseBrDate(item.dataVinculacao),
    latitude: parseCoord(item.latitude),
    longitude: parseCoord(item.longitude),
    validacaoGeo: emptyToNull(item.validacao),
    statusSigaf: emptyToNull(item.statusSIGAF),
    srid: emptyToNull(item.srid),
    src: emptyToNull(item.src),
    produtos: (item.produtos ?? []).map(normalizeProduto),
  };
}
