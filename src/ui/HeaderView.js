import { escapeHtml } from '../domain/enums.js';
import { exportTripToJson, readTripsFromJsonFile } from '../io/jsonPorter.js';
import { copyTripMarkdown } from '../io/markdownExport.js';

export class HeaderView {
  constructor(store, { onOpenNewRoute, showToast }) {
    this.store = store;
    this.onOpenNewRoute = onOpenNewRoute;
    this.showToast = showToast;

    this.tripSelector = document.getElementById('trip-selector');
    this.tripDivider = document.getElementById('header-trip-divider');
    this.btnNewTrip = document.getElementById('btn-new-trip');
    this.btnDeleteTrip = document.getElementById('btn-delete-trip');
    this.btnImportJson = document.getElementById('btn-import-json');
    this.fileInput = document.getElementById('json-file-input');
    this.btnExportJson = document.getElementById('btn-export-json');
    this.btnCopyMd = document.getElementById('btn-copy-md');
    this.btnAddRoute = document.getElementById('btn-add-route');

    // Empty State & Workspace Containers
    this.emptyStateSection = document.getElementById('empty-state-section');
    this.workspaceContent = document.getElementById('workspace-content');
    this.btnEmptyNewTrip = document.getElementById('btn-empty-new-trip');
    this.btnEmptyImportJson = document.getElementById('btn-empty-import-json');

    // New Trip Modal elements
    this.tripModal = document.getElementById('trip-modal');
    this.tripForm = document.getElementById('trip-form');
    this.btnCloseTripModal = document.getElementById('btn-close-trip-modal');
    this.btnCancelTripModal = document.getElementById('btn-cancel-trip-modal');

    this.bindEvents();
  }

  openNewTripModal() {
    this.tripForm?.reset();
    this.tripModal?.classList.remove('hidden');
    this.tripModal?.classList.add('flex');
  }

  bindEvents() {
    this.tripSelector?.addEventListener('change', (e) => {
      this.store.setActiveTrip(e.target.value);
    });

    this.btnNewTrip?.addEventListener('click', () => this.openNewTripModal());
    this.btnEmptyNewTrip?.addEventListener('click', () => this.openNewTripModal());

    const closeTripModal = () => {
      this.tripModal?.classList.add('hidden');
      this.tripModal?.classList.remove('flex');
    };

    this.btnCloseTripModal?.addEventListener('click', closeTripModal);
    this.btnCancelTripModal?.addEventListener('click', closeTripModal);

    this.tripForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('trip-title-input').value;
      const originCity = document.getElementById('trip-origin-city-input').value;
      const destinationCity = document.getElementById('trip-dest-city-input').value;

      await this.store.createTrip({
        title,
        originCity,
        destinationCity,
      });
      closeTripModal();
      this.showToast('Новая поездка создана');
    });

    this.btnDeleteTrip?.addEventListener('click', async () => {
      const trip = this.store.getActiveTrip();
      if (!trip) return;
      if (!confirm(`Удалить поездку «${trip.title}»?`)) return;
      await this.store.deleteActiveTrip();
      this.showToast('Поездка удалена');
    });

    this.btnExportJson?.addEventListener('click', () => {
      const trip = this.store.getActiveTrip();
      if (!trip) return;
      exportTripToJson(trip);
      this.showToast('JSON-файл поездки сохранен');
    });

    this.btnImportJson?.addEventListener('click', () => this.fileInput?.click());
    this.btnEmptyImportJson?.addEventListener('click', () => this.fileInput?.click());

    this.fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const trips = await readTripsFromJsonFile(file);
        const imported = await this.store.importTrips(trips);
        this.showToast(`Загружена поездка: ${imported.title}`);
      } catch (err) {
        this.showToast(`Ошибка импорта: ${err.message}`);
      } finally {
        this.fileInput.value = '';
      }
    });

    this.btnCopyMd?.addEventListener('click', async () => {
      const trip = this.store.getActiveTrip();
      if (!trip) return;
      try {
        await copyTripMarkdown(trip);
        this.showToast('Таблица маршрутов скопирована в Markdown');
      } catch {
        this.showToast('Не удалось скопировать в буфер обмена');
      }
    });

    this.btnAddRoute?.addEventListener('click', () => {
      if (!this.store.getActiveTrip()) {
        this.openNewTripModal();
        return;
      }
      this.onOpenNewRoute();
    });
  }

  render(snapshot) {
    const { data, activeTrip } = snapshot;
    const hasTrips = Boolean(activeTrip);

    if (this.emptyStateSection && this.workspaceContent) {
      this.emptyStateSection.classList.toggle('hidden', hasTrips);
      this.emptyStateSection.classList.toggle('flex', !hasTrips);
      this.workspaceContent.classList.toggle('hidden', !hasTrips);
    }

    // Hide trip-dependent controls in header when no trips exist
    this.tripSelector?.classList.toggle('hidden', !hasTrips);
    this.btnDeleteTrip?.classList.toggle('hidden', !hasTrips);
    this.btnExportJson?.classList.toggle('hidden', !hasTrips);
    this.btnCopyMd?.classList.toggle('hidden', !hasTrips);
    this.btnAddRoute?.classList.toggle('hidden', !hasTrips);

    if (this.tripSelector && hasTrips) {
      this.tripSelector.innerHTML = data.trips
        .map(
          (t) =>
            `<option value="${escapeHtml(t.id)}" ${t.id === activeTrip.id ? 'selected' : ''}>${escapeHtml(t.title)} (${t.routes.length})</option>`
        )
        .join('');
    }
  }
}
