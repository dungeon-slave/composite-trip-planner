import {
  TransportType,
  ConnectionType,
  WarningTag,
  detectHubType,
  escapeHtml,
} from '../domain/enums.js';

export class RouteModalView {
  constructor(store, { showToast }) {
    this.store = store;
    this.showToast = showToast;

    this.modal = document.getElementById('route-modal');
    this.titleEl = document.getElementById('route-modal-title');
    this.form = document.getElementById('route-form');
    this.idInput = document.getElementById('route-id-input');
    this.nameInput = document.getElementById('route-name-input');
    this.priceInput = document.getElementById('route-price-input');
    this.hoursInput = document.getElementById('route-hours-input');
    this.minsInput = document.getElementById('route-mins-input');
    this.connInput = document.getElementById('route-connection-input');
    this.tagsContainer = document.getElementById('route-tags-container');
    this.outboundList = document.getElementById('outbound-legs-list');
    this.inboundList = document.getElementById('inbound-legs-list');
    this.notesInput = document.getElementById('route-notes-input');

    this.selectedTags = new Set();

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById('btn-close-route-modal')?.addEventListener('click', () => this.close());
    document.getElementById('btn-cancel-route-modal')?.addEventListener('click', () => this.close());

    document.getElementById('btn-add-outbound-leg')?.addEventListener('click', () => {
      this.appendLegRow(this.outboundList, { transport: TransportType.FLIGHT });
    });

    document.getElementById('btn-add-inbound-leg')?.addEventListener('click', () => {
      this.appendLegRow(this.inboundList, { transport: TransportType.FLIGHT });
    });

    this.form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const hours = Math.max(0, Number(this.hoursInput.value) || 0);
      const mins = Math.max(0, Number(this.minsInput.value) || 0);

      const outboundSegments = this.readSegmentsFromContainer(this.outboundList);
      const inboundSegments = this.readSegmentsFromContainer(this.inboundList);

      if (outboundSegments.length === 0 && inboundSegments.length === 0) {
        this.showToast('Добавьте хотя бы одно плечо маршрута');
        return;
      }

      await this.store.saveRoute({
        id: this.idInput.value || null,
        name: this.nameInput.value.trim(),
        price: Math.max(0, Number(this.priceInput.value) || 0),
        totalDurationMinutes: hours * 60 + mins,
        connectionType: this.connInput.value,
        tags: Array.from(this.selectedTags),
        outboundSegments,
        inboundSegments,
        notes: this.notesInput.value.trim(),
      });

      this.close();
      this.showToast('Маршрут сохранен');
    });
  }

  renderTagChips() {
    if (!this.tagsContainer) return;
    this.tagsContainer.innerHTML = Object.values(WarningTag)
      .map((tag) => {
        const active = this.selectedTags.has(tag.id);
        return `
          <button type="button" data-tag-chip="${tag.id}"
            class="px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
              active
                ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }">
            ${active ? '✓ ' : ''}${escapeHtml(tag.label)}
          </button>
        `;
      })
      .join('');

    this.tagsContainer.querySelectorAll('[data-tag-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-tag-chip');
        if (this.selectedTags.has(id)) this.selectedTags.delete(id);
        else this.selectedTags.add(id);
        this.renderTagChips();
      });
    });
  }

  /**
   * Simplified leg row: terminal types (fromType/toType) are auto-detected on save.
   */
  appendLegRow(container, seg = {}) {
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2.5';

    const transport = seg.transport || TransportType.FLIGHT;

    row.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
        <div class="sm:col-span-4">
          <label class="block text-[10px] text-slate-400 mb-0.5">Откуда *</label>
          <input type="text" data-field="from" required value="${escapeHtml(seg.from || '')}" placeholder="MSQ или Минск-Пасс."
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
        <div class="sm:col-span-4">
          <label class="block text-[10px] text-slate-400 mb-0.5">Куда *</label>
          <input type="text" data-field="to" required value="${escapeHtml(seg.to || '')}" placeholder="XIY или SVO"
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[10px] text-slate-400 mb-0.5">Транспорт</label>
          <select data-field="transport" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200">
            <option value="${TransportType.FLIGHT}" ${transport === TransportType.FLIGHT ? 'selected' : ''}>Самолет</option>
            <option value="${TransportType.TRAIN}" ${transport === TransportType.TRAIN ? 'selected' : ''}>Поезд</option>
            <option value="${TransportType.BUS}" ${transport === TransportType.BUS ? 'selected' : ''}>Автобус</option>
            <option value="${TransportType.TRANSFER}" ${transport === TransportType.TRANSFER ? 'selected' : ''}>Трансфер</option>
          </select>
        </div>
        <div class="sm:col-span-2 flex justify-end">
          <button type="button" data-remove-leg class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-700 text-slate-400 hover:text-rose-300 text-xs transition">
            Удалить
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
        <div class="sm:col-span-5">
          <label class="block text-[10px] text-slate-400 mb-0.5">Перевозчик / Рейс</label>
          <input type="text" data-field="carrier" value="${escapeHtml(seg.carrier || '')}" placeholder="Air China CA 814"
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[10px] text-slate-400 mb-0.5">Вылет</label>
          <input type="text" data-field="departTime" value="${escapeHtml(seg.departTime || '')}" placeholder="Сб 20:30"
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[10px] text-slate-400 mb-0.5">Прилет</label>
          <input type="text" data-field="arriveTime" value="${escapeHtml(seg.arriveTime || '')}" placeholder="Вс 09:55"
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
        <div class="sm:col-span-3">
          <label class="block text-[10px] text-slate-400 mb-0.5">Стыковка после (мин)</label>
          <input type="number" min="0" data-field="layoverAfterMinutes" value="${Number(seg.layoverAfterMinutes) || 0}"
            class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white" />
        </div>
      </div>
    `;

    row.querySelector('[data-remove-leg]')?.addEventListener('click', () => {
      row.remove();
    });

    container.appendChild(row);
  }

  readSegmentsFromContainer(container) {
    const rows = container?.querySelectorAll(':scope > div') || [];
    const segs = [];
    rows.forEach((row) => {
      const from = row.querySelector('[data-field="from"]')?.value.trim();
      const to = row.querySelector('[data-field="to"]')?.value.trim();
      if (!from || !to) return;
      const transport = row.querySelector('[data-field="transport"]')?.value || TransportType.FLIGHT;
      segs.push({
        from,
        fromType: detectHubType(from, transport),
        to,
        toType: detectHubType(to, transport),
        transport,
        carrier: row.querySelector('[data-field="carrier"]')?.value.trim() || 'Рейс',
        departTime: row.querySelector('[data-field="departTime"]')?.value.trim() || '',
        arriveTime: row.querySelector('[data-field="arriveTime"]')?.value.trim() || '',
        layoverAfterMinutes: Math.max(0, Number(row.querySelector('[data-field="layoverAfterMinutes"]')?.value) || 0),
      });
    });
    return segs;
  }

  openNew() {
    const trip = this.store.getActiveTrip();
    if (!trip) return;
    this.titleEl.textContent = 'Новый вариант маршрута';
    this.idInput.value = '';
    this.nameInput.value = '';
    this.priceInput.value = '';
    this.hoursInput.value = '';
    this.minsInput.value = '';
    this.connInput.value = ConnectionType.PROTECTED;
    this.notesInput.value = '';
    this.selectedTags = new Set(['baggage_included']);
    this.renderTagChips();

    this.outboundList.innerHTML = '';
    this.inboundList.innerHTML = '';

    this.appendLegRow(this.outboundList, { transport: TransportType.FLIGHT });
    this.appendLegRow(this.inboundList, { transport: TransportType.FLIGHT });

    this.modal.classList.remove('hidden');
    this.modal.classList.add('flex');
  }

  openEdit(route) {
    this.titleEl.textContent = `Редактирование: ${route.name}`;
    this.idInput.value = route.id;
    this.nameInput.value = route.name;
    this.priceInput.value = route.price;

    const total = Number(route.totalDurationMinutes) || 0;
    this.hoursInput.value = total ? Math.floor(total / 60) : '';
    this.minsInput.value = total ? total % 60 : '';

    this.connInput.value = route.connectionType || ConnectionType.PROTECTED;
    this.notesInput.value = route.notes || '';
    this.selectedTags = new Set(route.tags || []);
    this.renderTagChips();

    this.outboundList.innerHTML = '';
    this.inboundList.innerHTML = '';

    (route.outboundSegments || []).forEach((seg) => this.appendLegRow(this.outboundList, seg));
    (route.inboundSegments || []).forEach((seg) => this.appendLegRow(this.inboundList, seg));

    this.modal.classList.remove('hidden');
    this.modal.classList.add('flex');
  }

  close() {
    this.modal.classList.add('hidden');
    this.modal.classList.remove('flex');
  }
}
