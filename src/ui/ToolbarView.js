export class ToolbarView {
  constructor(store) {
    this.store = store;
    this.counterEl = document.getElementById('routes-counter');
    this.hubPill = document.getElementById('hub-filter-pill');
    this.hubCodeEl = document.getElementById('hub-filter-code');
    this.btnClearHub = document.getElementById('btn-clear-hub-filter');
    this.sortSelect = document.getElementById('sort-select');
    this.btnGlobalOut = document.getElementById('btn-global-outbound');
    this.btnGlobalIn = document.getElementById('btn-global-inbound');

    this.bindEvents();
  }

  bindEvents() {
    this.btnClearHub?.addEventListener('click', () => {
      this.store.clearHubFilter();
    });

    this.sortSelect?.addEventListener('change', (e) => {
      this.store.setSortBy(e.target.value);
    });

    this.btnGlobalOut?.addEventListener('click', () => {
      this.store.setAllCardsDirection('outbound');
    });

    this.btnGlobalIn?.addEventListener('click', () => {
      this.store.setAllCardsDirection('inbound');
    });
  }

  updateGlobalDirectionStyles(dir) {
    if (!this.btnGlobalOut || !this.btnGlobalIn) return;
    if (dir === 'outbound') {
      this.btnGlobalOut.className =
        'px-2.5 py-1 rounded-md font-medium transition text-emerald-300 bg-emerald-500/15 border border-emerald-500/30';
      this.btnGlobalIn.className =
        'px-2.5 py-1 rounded-md font-medium transition text-slate-400 hover:text-slate-200 border border-transparent';
    } else if (dir === 'inbound') {
      this.btnGlobalIn.className =
        'px-2.5 py-1 rounded-md font-medium transition text-sky-300 bg-sky-500/15 border border-sky-500/30';
      this.btnGlobalOut.className =
        'px-2.5 py-1 rounded-md font-medium transition text-slate-400 hover:text-slate-200 border border-transparent';
    } else {
      this.btnGlobalOut.className =
        'px-2.5 py-1 rounded-md font-medium transition text-slate-300 hover:text-white border border-transparent';
      this.btnGlobalIn.className =
        'px-2.5 py-1 rounded-md font-medium transition text-slate-300 hover:text-white border border-transparent';
    }
  }

  render(snapshot, filteredCount) {
    const { activeTrip, uiState } = snapshot;
    if (!activeTrip) return;

    if (this.counterEl) {
      this.counterEl.textContent = `Варианты маршрутов (${filteredCount} из ${activeTrip.routes.length})`;
    }

    if (this.hubPill && this.hubCodeEl) {
      if (uiState.filterNodeCode) {
        this.hubCodeEl.textContent = uiState.filterNodeCode;
        this.hubPill.classList.remove('hidden');
        this.hubPill.classList.add('inline-flex');
      } else {
        this.hubPill.classList.add('hidden');
        this.hubPill.classList.remove('inline-flex');
      }
    }

    if (this.sortSelect) {
      this.sortSelect.value = uiState.sortBy;
    }

    this.updateGlobalDirectionStyles(uiState.globalDirection);
  }
}
