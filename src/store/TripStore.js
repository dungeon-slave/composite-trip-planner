import { Currency } from '../domain/enums.js';

const STORAGE_KEY = 'composite_trip_planner_state_v1';

/**
 * TripStore — Single Source of Truth with Pub/Sub EventEmitter.
 * Starts cleanly with an empty trips list (no static mocks).
 * Persistence methods are async-ready for future cloud backend integration.
 */
export class TripStore {
  constructor() {
    this.listeners = new Map();
    this.data = {
      schemaVersion: '2.0',
      activeTripId: null,
      trips: [],
    };
    this.uiState = {
      selectedRouteId: null,
      filterNodeCode: null,
      sortBy: 'favorite',
      globalDirection: 'outbound',
      cardDirections: {},
    };
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  emit(event, payload) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }

  async init() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.trips)) {
          this.data = {
            schemaVersion: parsed.schemaVersion || '2.0',
            activeTripId: parsed.activeTripId || parsed.trips[0]?.id || null,
            trips: parsed.trips,
          };
        }
      }
    } catch (err) {
      console.warn('Failed to parse saved trips from localStorage, starting fresh.', err);
    }

    this.emit('state:changed', this.getSnapshot());
  }

  async persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
  }

  getSnapshot() {
    return {
      data: this.data,
      activeTrip: this.getActiveTrip(),
      uiState: this.uiState,
    };
  }

  getActiveTrip() {
    if (!this.data.trips.length) return null;
    return (
      this.data.trips.find((t) => t.id === this.data.activeTripId) ||
      this.data.trips[0]
    );
  }

  async setActiveTrip(tripId) {
    if (this.data.activeTripId === tripId) return;
    this.data.activeTripId = tripId;
    this.uiState.selectedRouteId = null;
    this.uiState.filterNodeCode = null;
    this.uiState.cardDirections = {};
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
  }

  async createTrip({ title, originCity, destinationCity }) {
    const cleanOrigin = (originCity || 'Старт').trim();
    const cleanDest = (destinationCity || 'Финиш').trim();
    const newTrip = {
      id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      originCity: cleanOrigin,
      destinationCity: cleanDest,
      originCode: cleanOrigin,
      destinationCode: cleanDest,
      currency: Currency.USD.code,
      createdAt: new Date().toISOString(),
      routes: [],
    };
    this.data.trips.push(newTrip);
    this.data.activeTripId = newTrip.id;
    this.uiState.selectedRouteId = null;
    this.uiState.filterNodeCode = null;
    this.uiState.cardDirections = {};
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
    return newTrip;
  }

  async deleteActiveTrip() {
    const current = this.getActiveTrip();
    if (!current) return;
    this.data.trips = this.data.trips.filter((t) => t.id !== current.id);
    this.data.activeTripId = this.data.trips[0]?.id || null;
    this.uiState.selectedRouteId = null;
    this.uiState.filterNodeCode = null;
    this.uiState.cardDirections = {};
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
  }

  async importTrips(importedTrips) {
    importedTrips.forEach((trip) => {
      this.data.trips.push(trip);
    });
    const lastImported = importedTrips[importedTrips.length - 1];
    this.data.activeTripId = lastImported.id;
    this.uiState.selectedRouteId = null;
    this.uiState.filterNodeCode = null;
    this.uiState.cardDirections = {};
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
    return lastImported;
  }

  async saveRoute(routePayload) {
    const trip = this.getActiveTrip();
    if (!trip) return;
    const existingIdx = trip.routes.findIndex((r) => r.id === routePayload.id);
    if (existingIdx >= 0) {
      trip.routes[existingIdx] = {
        ...trip.routes[existingIdx],
        ...routePayload,
      };
    } else {
      trip.routes.unshift({
        ...routePayload,
        id: `route_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        isFavorite: false,
      });
    }
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
  }

  async duplicateRoute(routeId) {
    const trip = this.getActiveTrip();
    if (!trip) return null;
    const orig = trip.routes.find((r) => r.id === routeId);
    if (!orig) return null;
    const copy = JSON.parse(JSON.stringify(orig));
    copy.id = `route_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    copy.name = `${orig.name} (копия)`;
    copy.isFavorite = false;
    const idx = trip.routes.findIndex((r) => r.id === routeId);
    trip.routes.splice(idx + 1, 0, copy);
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
    return copy;
  }

  async deleteRoute(routeId) {
    const trip = this.getActiveTrip();
    if (!trip) return;
    trip.routes = trip.routes.filter((r) => r.id !== routeId);
    if (this.uiState.selectedRouteId === routeId) {
      this.uiState.selectedRouteId = null;
    }
    delete this.uiState.cardDirections[routeId];
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
  }

  async toggleFavorite(routeId) {
    const trip = this.getActiveTrip();
    if (!trip) return;
    const route = trip.routes.find((r) => r.id === routeId);
    if (!route) return;
    route.isFavorite = !route.isFavorite;
    await this.persist();
    this.emit('state:changed', this.getSnapshot());
  }

  selectRoute(routeId) {
    this.uiState.selectedRouteId =
      this.uiState.selectedRouteId === routeId ? null : routeId;
    this.emit('selection:changed', this.getSnapshot());
  }

  clearRouteSelection() {
    this.uiState.selectedRouteId = null;
    this.emit('selection:changed', this.getSnapshot());
  }

  toggleHubFilter(hubCode) {
    this.uiState.filterNodeCode =
      this.uiState.filterNodeCode === hubCode ? null : hubCode;
    this.emit('filter:changed', this.getSnapshot());
  }

  clearHubFilter() {
    this.uiState.filterNodeCode = null;
    this.emit('filter:changed', this.getSnapshot());
  }

  setSortBy(sortBy) {
    this.uiState.sortBy = sortBy;
    this.emit('filter:changed', this.getSnapshot());
  }

  setCardDirection(routeId, dir) {
    this.uiState.cardDirections[routeId] = dir;
    this.emit('direction:changed', { routeId, dir, snapshot: this.getSnapshot() });
  }

  setAllCardsDirection(dir) {
    const trip = this.getActiveTrip();
    if (!trip) return;
    this.uiState.globalDirection = dir;
    trip.routes.forEach((r) => {
      this.uiState.cardDirections[r.id] = dir;
    });
    this.emit('direction:all-changed', { dir, snapshot: this.getSnapshot() });
  }
}
