import {
  Currency,
  TransportType,
  TransportMeta,
  HubMeta,
  ConnectionType,
  WarningTag,
  formatDuration,
  escapeHtml,
} from '../domain/enums.js';

function getTagBadgeHtml(tagId) {
  const tag = Object.values(WarningTag).find((t) => t.id === tagId);
  if (!tag) return '';
  const toneClasses = {
    danger: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
    warning: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    neutral: 'bg-slate-800/80 text-slate-300 border-slate-700/80',
  };
  return `<span class="px-2 py-0.5 rounded-md text-[11px] font-medium border ${toneClasses[tag.tone] || toneClasses.neutral}">${escapeHtml(tag.label)}</span>`;
}

function renderSegmentsStackHtml(segments) {
  if (!segments || segments.length === 0) {
    return '<div class="text-xs text-slate-500 italic py-3">Сегменты не указаны</div>';
  }

  return segments
    .map((seg, idx) => {
      const tMeta = TransportMeta[seg.transport] || TransportMeta[TransportType.FLIGHT];
      const fromHub = HubMeta[seg.fromType] || HubMeta.airport;
      const toHub = HubMeta[seg.toType] || HubMeta.airport;

      const layoverHtml =
        seg.layoverAfterMinutes > 0 && idx < segments.length - 1
          ? `<div class="ml-3 my-1 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <span>Пересадка (${escapeHtml(toHub.label.toLowerCase())} ${escapeHtml(seg.to)}):</span>
              <strong class="text-slate-300 font-medium">${formatDuration(seg.layoverAfterMinutes)}</strong>
             </div>`
          : '';

      return `
        <div>
          <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-slate-800/80 rounded-xl px-3 py-2 text-xs">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">${escapeHtml(tMeta.short)}</span>
              <span class="text-slate-700">·</span>
              <span class="font-bold text-slate-100">${escapeHtml(seg.from)}</span>
              <span class="text-[11px] text-slate-500">${escapeHtml(fromHub.label.toLowerCase())}</span>
              <span class="text-slate-600">→</span>
              <span class="font-bold text-slate-100">${escapeHtml(seg.to)}</span>
              <span class="text-[11px] text-slate-500">${escapeHtml(toHub.label.toLowerCase())}</span>
              <span class="text-slate-700">·</span>
              <span class="text-slate-300 font-medium">${escapeHtml(seg.carrier)}</span>
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              ${escapeHtml(seg.departTime || '')}${seg.departTime && seg.arriveTime ? ' → ' : ''}${escapeHtml(seg.arriveTime || '')}
            </div>
          </div>
          ${layoverHtml}
        </div>
      `;
    })
    .join('');
}

function pluralizeLegs(count) {
  if (count === 1) return '1 плечо';
  if (count >= 2 && count <= 4) return `${count} плеча`;
  return `${count} плеч`;
}

/**
 * RouteCardView — Clean comparison cards with calm tag palette,
 * hover-revealed secondary actions, Segmented Control, and zero-flicker updates.
 */
export class RouteCardView {
  constructor(store, { onEditRoute, showToast }) {
    this.store = store;
    this.onEditRoute = onEditRoute;
    this.showToast = showToast;
    this.gridEl = document.getElementById('routes-grid');
  }

  getFilteredAndSortedRoutes(snapshot) {
    const { activeTrip, uiState } = snapshot;
    if (!activeTrip) return [];
    let list = [...activeTrip.routes];

    if (uiState.filterNodeCode) {
      const target = uiState.filterNodeCode;
      list = list.filter((r) => {
        const allSegs = [...(r.outboundSegments || []), ...(r.inboundSegments || [])];
        return allSegs.some((s) => s.from === target || s.to === target);
      });
    }

    if (uiState.sortBy === 'price_asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (uiState.sortBy === 'duration_asc') {
      list.sort((a, b) => (a.totalDurationMinutes || 99999) - (b.totalDurationMinutes || 99999));
    } else if (uiState.sortBy === 'reliability') {
      list.sort((a, b) => {
        const scoreA = a.connectionType === ConnectionType.PROTECTED ? 0 : 1;
        const scoreB = b.connectionType === ConnectionType.PROTECTED ? 0 : 1;
        return scoreA - scoreB || a.price - b.price;
      });
    } else {
      list.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));
    }

    return list;
  }

  applyCardDirectionInPlace(routeId, dir) {
    const card = this.gridEl?.querySelector(`[data-route-card="${CSS.escape(routeId)}"]`);
    if (!card) return;

    const btnOut = card.querySelector('[data-dir-btn="outbound"]');
    const btnIn = card.querySelector('[data-dir-btn="inbound"]');
    const panelOut = card.querySelector('[data-leg-panel="outbound"]');
    const panelIn = card.querySelector('[data-leg-panel="inbound"]');

    if (btnOut && btnIn) {
      if (dir === 'outbound') {
        btnOut.className =
          'flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
        btnIn.className =
          'flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 text-slate-400 hover:text-slate-200 border border-transparent';
      } else {
        btnIn.className =
          'flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 bg-sky-500/15 text-sky-300 border border-sky-500/35';
        btnOut.className =
          'flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 text-slate-400 hover:text-slate-200 border border-transparent';
      }
    }

    if (panelOut && panelIn) {
      panelOut.setAttribute('data-visible', dir === 'outbound' ? 'true' : 'false');
      panelIn.setAttribute('data-visible', dir === 'inbound' ? 'true' : 'false');
    }
  }

  applyAllDirectionsInPlace(dir) {
    const cards = this.gridEl?.querySelectorAll('[data-route-card]') || [];
    cards.forEach((card) => {
      const routeId = card.getAttribute('data-route-card');
      this.applyCardDirectionInPlace(routeId, dir);
    });
  }

  updateSelectionHighlight(selectedRouteId) {
    const cards = this.gridEl?.querySelectorAll('[data-route-card]') || [];
    cards.forEach((card) => {
      const id = card.getAttribute('data-route-card');
      const isSelected = id === selectedRouteId;
      if (isSelected) {
        card.classList.add('border-indigo-500', 'ring-2', 'ring-indigo-500/30', 'bg-slate-900');
        card.classList.remove('border-slate-800', 'bg-slate-900/75');
      } else {
        card.classList.remove('border-indigo-500', 'ring-2', 'ring-indigo-500/30', 'bg-slate-900');
        card.classList.add('border-slate-800', 'bg-slate-900/75');
      }
    });
  }

  render(snapshot) {
    if (!this.gridEl) return 0;
    const { activeTrip, uiState } = snapshot;
    if (!activeTrip) {
      this.gridEl.innerHTML = '';
      return 0;
    }

    const routes = this.getFilteredAndSortedRoutes(snapshot);

    if (routes.length === 0) {
      const isFiltered = Boolean(uiState.filterNodeCode);
      this.gridEl.innerHTML = `
        <div class="col-span-full bg-slate-900/60 border border-dashed border-slate-700 rounded-2xl p-10 text-center">
          <p class="text-sm text-slate-300 font-medium mb-1">
            ${isFiltered ? 'Нет маршрутов через выбранный узел' : 'В этой поездке пока нет маршрутов'}
          </p>
          <p class="text-xs text-slate-500">
            ${isFiltered ? 'Сбросьте фильтр по узлу на графе.' : 'Нажмите «+ Добавить маршрут» в верхней панели, чтобы создать первый вариант.'}
          </p>
        </div>
      `;
      return 0;
    }

    this.gridEl.innerHTML = routes
      .map((route) => {
        const isSelected = uiState.selectedRouteId === route.id;
        const activeDir = uiState.cardDirections[route.id] || uiState.globalDirection || 'outbound';

        // Calm palette: neutral badge for protected ticket, amber tint only for self-transfer risk
        const connBadge =
          route.connectionType === ConnectionType.PROTECTED
            ? '<span class="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-800/80 text-slate-200 border border-slate-700/80">Единый билет</span>'
            : '<span class="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/10 text-amber-300 border border-amber-500/30">Самостыковка</span>';

        const tagsHtml = (route.tags || []).map(getTagBadgeHtml).join('');
        const outCount = route.outboundSegments?.length || 0;
        const inCount = route.inboundSegments?.length || 0;

        return `
          <article data-route-card="${escapeHtml(route.id)}"
            class="group cursor-pointer rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3.5 ${
              isSelected
                ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-slate-900'
                : 'border-slate-800 hover:border-slate-700 bg-slate-900/75'
            }">
            <div>
              <!-- Header: Badges & Price -->
              <div class="flex items-start justify-between gap-3 mb-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  ${connBadge}
                  ${tagsHtml}
                </div>
                <div class="text-right shrink-0">
                  <div class="text-xl sm:text-2xl font-extrabold text-emerald-400 font-mono leading-none">
                    ${route.price} <span class="text-base">${Currency.USD.symbol}</span>
                  </div>
                  <div class="text-[11px] text-slate-400 mt-1 font-mono">${formatDuration(route.totalDurationMinutes)}</div>
                </div>
              </div>

              <!-- Route Title & Hover-Revealed Secondary Actions -->
              <div class="flex items-center justify-between gap-2 mb-3">
                <h3 class="text-base font-bold text-white leading-snug">${escapeHtml(route.name)}</h3>
                <div class="flex items-center gap-0.5 shrink-0" data-card-actions>
                  <button type="button" data-action="favorite" title="В избранное"
                    class="p-1.5 rounded-lg hover:bg-slate-800/80 transition ${
                      route.isFavorite ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                    }">
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="${route.isFavorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                    </svg>
                  </button>
                  <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                    <button type="button" data-action="edit" title="Редактировать"
                      class="p-1.5 rounded-lg hover:bg-slate-800/80 text-slate-400 hover:text-white transition">
                      <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                      </svg>
                    </button>
                    <button type="button" data-action="duplicate" title="Дублировать"
                      class="p-1.5 rounded-lg hover:bg-slate-800/80 text-slate-400 hover:text-white transition">
                      <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                      </svg>
                    </button>
                    <button type="button" data-action="delete" title="Удалить"
                      class="p-1.5 rounded-lg hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 transition">
                      <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Segmented Control: Outbound vs Inbound -->
              <div class="flex items-center gap-1 bg-slate-950/90 border border-slate-800 rounded-xl p-1 mb-3" data-segmented-control>
                <button type="button" data-dir-btn="outbound"
                  class="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                    activeDir === 'outbound'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }">
                  <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>Туда · ${pluralizeLegs(outCount)}</span>
                </button>
                <button type="button" data-dir-btn="inbound"
                  class="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                    activeDir === 'inbound'
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }">
                  <span class="w-2 h-2 rounded-full bg-sky-400"></span>
                  <span>Обратно · ${pluralizeLegs(inCount)}</span>
                </button>
              </div>

              <!-- Stacked Panels Stage (Zero Height Shift & Zero Flicker) -->
              <div class="leg-panels-stage">
                <div class="leg-panel-item space-y-2" data-leg-panel="outbound" data-visible="${activeDir === 'outbound' ? 'true' : 'false'}">
                  ${renderSegmentsStackHtml(route.outboundSegments)}
                </div>
                <div class="leg-panel-item space-y-2" data-leg-panel="inbound" data-visible="${activeDir === 'inbound' ? 'true' : 'false'}">
                  ${renderSegmentsStackHtml(route.inboundSegments)}
                </div>
              </div>
            </div>

            ${
              route.notes
                ? `<div class="bg-slate-950/60 border border-slate-800/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-300 leading-relaxed">
                    ${escapeHtml(route.notes)}
                   </div>`
                : ''
            }
          </article>
        `;
      })
      .join('');

    this.gridEl.querySelectorAll('[data-route-card]').forEach((cardEl) => {
      const routeId = cardEl.getAttribute('data-route-card');

      cardEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-card-actions]') || e.target.closest('[data-segmented-control]')) {
          return;
        }
        this.store.selectRoute(routeId);
      });

      cardEl.querySelectorAll('[data-dir-btn]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const dir = btn.getAttribute('data-dir-btn');
          this.store.setCardDirection(routeId, dir);
        });
      });

      cardEl.querySelector('[data-action="favorite"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.store.toggleFavorite(routeId);
      });

      cardEl.querySelector('[data-action="edit"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const route = this.store.getActiveTrip()?.routes.find((r) => r.id === routeId);
        if (route) this.onEditRoute(route);
      });

      cardEl.querySelector('[data-action="duplicate"]')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const copy = await this.store.duplicateRoute(routeId);
        if (copy) {
          this.showToast('Маршрут продублирован');
          this.onEditRoute(copy);
        }
      });

      cardEl.querySelector('[data-action="delete"]')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!confirm('Удалить этот вариант маршрута?')) return;
        await this.store.deleteRoute(routeId);
        this.showToast('Вариант удален');
      });
    });

    return routes.length;
  }
}
