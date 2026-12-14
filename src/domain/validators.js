import { Currency, TransportType, ConnectionType, detectHubType } from './enums.js';

/**
 * Validates and normalizes imported JSON payloads into the canonical TripStore schema.
 * Supports both single-trip exports and full multi-trip backups.
 */
export function normalizeSegment(seg) {
  const transport = Object.values(TransportType).includes(seg.transport)
    ? seg.transport
    : TransportType.FLIGHT;

  return {
    from: String(seg.from || '').trim(),
    fromType: seg.fromType || detectHubType(seg.from, transport),
    to: String(seg.to || '').trim(),
    toType: seg.toType || detectHubType(seg.to, transport),
    transport,
    carrier: String(seg.carrier || 'Рейс').trim(),
    departTime: String(seg.departTime || '').trim(),
    arriveTime: String(seg.arriveTime || '').trim(),
    layoverAfterMinutes: Math.max(0, Number(seg.layoverAfterMinutes) || 0),
  };
}

export function normalizeRoute(route, idx = 0) {
  const outboundSegments = Array.isArray(route.outboundSegments)
    ? route.outboundSegments.map(normalizeSegment).filter(s => s.from && s.to)
    : [];
  const inboundSegments = Array.isArray(route.inboundSegments)
    ? route.inboundSegments.map(normalizeSegment).filter(s => s.from && s.to)
    : [];

  return {
    id: String(route.id || `route_${Date.now()}_${idx}`),
    name: String(route.name || `Вариант ${idx + 1}`).trim(),
    isFavorite: Boolean(route.isFavorite),
    price: Math.max(0, Number(route.price) || 0),
    currency: Currency.USD.code,
    totalDurationMinutes: Math.max(0, Number(route.totalDurationMinutes) || 0),
    connectionType: Object.values(ConnectionType).includes(route.connectionType)
      ? route.connectionType
      : ConnectionType.PROTECTED,
    tags: Array.isArray(route.tags) ? route.tags.map(String) : [],
    notes: String(route.notes || '').trim(),
    outboundSegments,
    inboundSegments,
  };
}

export function normalizeTrip(rawTrip) {
  if (!rawTrip || typeof rawTrip !== 'object') {
    throw new Error('Некорректная структура поездки в JSON.');
  }

  const routes = Array.isArray(rawTrip.routes)
    ? rawTrip.routes.map((r, idx) => normalizeRoute(r, idx))
    : [];

  const firstOut = routes[0]?.outboundSegments?.[0];
  const lastOut = routes[0]?.outboundSegments?.[routes[0]?.outboundSegments?.length - 1];

  const originCode = String(rawTrip.originCode || firstOut?.from || 'START').trim();
  const destinationCode = String(rawTrip.destinationCode || lastOut?.to || 'FINISH').trim();

  return {
    id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: String(rawTrip.title || `${originCode} — ${destinationCode}`).trim(),
    originCity: String(rawTrip.originCity || originCode).trim(),
    destinationCity: String(rawTrip.destinationCity || destinationCode).trim(),
    originCode,
    destinationCode,
    currency: Currency.USD.code,
    createdAt: rawTrip.createdAt || new Date().toISOString(),
    routes,
  };
}

export function parseImportedJson(rawData) {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('JSON-файл должен содержать объект поездки.');
  }

  if (Array.isArray(rawData.trips) && rawData.trips.length > 0) {
    return rawData.trips.map(normalizeTrip);
  }

  if (Array.isArray(rawData.routes)) {
    return [normalizeTrip(rawData)];
  }

  throw new Error('В JSON не найден массив маршрутов (routes) или поездок (trips).');
}
