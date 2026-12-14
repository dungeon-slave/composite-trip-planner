/**
 * Domain Enums & Shared Formatting Helpers
 * Currency enum is designed for future multi-currency expansion (EUR, RUB, BYN).
 */

export const Currency = Object.freeze({
  USD: { code: 'USD', symbol: '$', label: 'Доллар США' },
});

export const TransportType = Object.freeze({
  FLIGHT: 'flight',
  TRAIN: 'train',
  BUS: 'bus',
  TRANSFER: 'transfer',
});

export const TransportMeta = Object.freeze({
  [TransportType.FLIGHT]: { short: 'Авиа', label: 'Самолет' },
  [TransportType.TRAIN]: { short: 'Поезд', label: 'Поезд' },
  [TransportType.BUS]: { short: 'Автобус', label: 'Автобус' },
  [TransportType.TRANSFER]: { short: 'Трансфер', label: 'Трансфер' },
});

export const HubType = Object.freeze({
  AIRPORT: 'airport',
  RAILWAY: 'railway',
  BUS_STATION: 'bus_station',
  CITY_HUB: 'city_hub',
});

export const HubMeta = Object.freeze({
  [HubType.AIRPORT]: { label: 'Аэропорт', badgeBg: 'rgba(14, 116, 144, 0.28)', badgeText: '#7dd3fc' },
  [HubType.RAILWAY]: { label: 'Ж/д вокзал', badgeBg: 'rgba(146, 64, 14, 0.32)', badgeText: '#fcd34d' },
  [HubType.BUS_STATION]: { label: 'Автовокзал', badgeBg: 'rgba(63, 98, 18, 0.32)', badgeText: '#bef264' },
  [HubType.CITY_HUB]: { label: 'Хаб', badgeBg: 'rgba(71, 85, 105, 0.4)', badgeText: '#cbd5e1' },
});

export const ConnectionType = Object.freeze({
  PROTECTED: 'protected',
  SELF_TRANSFER: 'self_transfer',
});

// Calm palette: neutral slate for informational tags, tinted badges only for risks
export const WarningTag = Object.freeze({
  SINGLE_PNR: { id: 'single_pnr', label: 'Единый PNR', tone: 'neutral' },
  BAGGAGE_INCLUDED: { id: 'baggage_included', label: 'Багаж включен', tone: 'neutral' },
  LONG_LAYOVER: { id: 'long_layover', label: 'Длинная ночная стыковка', tone: 'neutral' },
  SELF_TRANSFER: { id: 'self_transfer', label: 'Самостыковка (риск)', tone: 'danger' },
  VISA_REQUIRED: { id: 'visa_required', label: 'Нужна виза', tone: 'danger' },
  TERMINAL_CHANGE: { id: 'terminal_change', label: 'Смена вокзала/аэропорта', tone: 'warning' },
  CABIN_ONLY: { id: 'cabin_only', label: 'Только ручная кладь', tone: 'warning' },
});

export function detectHubType(code = '', transportHint = '') {
  const clean = String(code).trim();
  const lower = clean.toLowerCase();
  if (/вокзал|пасс|белор|ленинград|казан|ярослав|киевск|rail|station/i.test(lower)) {
    return HubType.RAILWAY;
  }
  if (/авто|bus/i.test(lower)) {
    return HubType.BUS_STATION;
  }
  if (/^[A-Z]{3}$/.test(clean)) {
    return HubType.AIRPORT;
  }
  if (transportHint === TransportType.TRAIN) return HubType.RAILWAY;
  if (transportHint === TransportType.BUS) return HubType.BUS_STATION;
  if (transportHint === TransportType.FLIGHT) return HubType.AIRPORT;
  return HubType.AIRPORT;
}

export function formatCarrierPillText(transport, carrier) {
  const tMeta = TransportMeta[transport] || TransportMeta[TransportType.FLIGHT];
  const cleanCarrier = String(carrier || '').trim();
  if (!cleanCarrier) return tMeta.label;
  // Avoid redundant prefixes like "Поезд · Поезд №002Б"
  if (cleanCarrier.toLowerCase().startsWith(tMeta.short.toLowerCase())) {
    return cleanCarrier;
  }
  return `${tMeta.short} · ${cleanCarrier}`;
}

export function formatDuration(totalMinutes) {
  const mins = Math.max(0, Number(totalMinutes) || 0);
  if (!mins) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h}ч ${m}м`;
  if (h) return `${h}ч`;
  return `${m}м`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
