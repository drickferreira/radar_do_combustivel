/** Constantes e tipos compartilhados (Fase 0 — mínimos). */

export const APP_NAME = 'Radar do Combustível';

export const API_HEALTH_PATH = '/health';

export type HealthStatus = {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
};
