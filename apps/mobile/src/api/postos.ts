import type {
  FiscalizacaoDto,
  PostoCompareResponseDto,
  PostoDetailDto,
  PostoSummaryDto,
} from '@radar/shared';

import { apiGet, apiPost } from './client';

export type NearbyQuery = {
  lat: number;
  lng: number;
  radiusMeters?: number;
  limit?: number;
  uf?: string;
  bandeira?: string;
  precoProduto?: string;
};

export type NearbyResponse = {
  query: {
    lat: number;
    lng: number;
    radiusMeters: number;
    limit: number;
    uf: string | null;
    bandeira: string | null;
    precoProduto: string | null;
  };
  count: number;
  items: PostoSummaryDto[];
};

export type SearchQuery = {
  cnpj?: string;
  uf?: string;
  municipio?: string;
  bandeira?: string;
  q?: string;
  produto?: string;
  limit?: number;
  offset?: number;
};

export type SearchResponse = {
  total: number;
  limit: number;
  offset: number;
  count: number;
  items: PostoSummaryDto[];
};

export type FiscalizacoesResponse = {
  postoId: number;
  count: number;
  disclaimer: string;
  items: FiscalizacaoDto[];
};

export function fetchNearby(query: NearbyQuery): Promise<NearbyResponse> {
  return apiGet<NearbyResponse>('/postos/nearby', query);
}

export function fetchPosto(id: number): Promise<PostoDetailDto> {
  return apiGet<PostoDetailDto>(`/postos/${id}`);
}

export function searchPostos(query: SearchQuery): Promise<SearchResponse> {
  return apiGet<SearchResponse>('/postos', query);
}

export function fetchFiscalizacoes(
  id: number,
): Promise<FiscalizacoesResponse> {
  return apiGet<FiscalizacoesResponse>(`/postos/${id}/fiscalizacoes`);
}

export type CompareQuery = {
  ids: number[];
  produto?: string;
  lat?: number;
  lng?: number;
};

export function fetchCompare(query: CompareQuery): Promise<PostoCompareResponseDto> {
  return apiPost<PostoCompareResponseDto>('/postos/compare', {
    ids: query.ids,
    produto: query.produto ?? 'GASOLINA',
    lat: query.lat,
    lng: query.lng,
  });
}
