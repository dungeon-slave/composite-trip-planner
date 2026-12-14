import {
  TransportType,
  TransportMeta,
  HubMeta,
  formatCarrierPillText,
  formatDuration,
  escapeHtml,
} from '../domain/enums.js';
import { buildGraphGeometry, computeDirectedEdgeCurve, GRAPH_CONSTANTS } from './graphLayout.js';
import { placeSegmentLabels, LABEL_BOX } from './labelPlacer.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  return el;
}

/**
 * GraphView — Static, calm SVG rendering engine with:
 * - Responsive ResizeObserver & fullscreenchange synchronization
 * - Uniform solid Bezier curves (no distracting animations or line patterns)
 * - Clean emoji-free hub cards and fixed-size carrier pills with transport text
 * - Click-to-morph detailed segment card inside the static container
 */
export class GraphView {
  constructor(store) {
    this.store = store;
    this.viewport = document.getElementById('graph-viewport');
    this.svg = document.getElementById('trip-graph-svg');
    this.bgRect = document.getElementById('graph-bg-rect');
    this.zonesLayer = document.getElementById('graph-zones-layer');
    this.columnsLayer = document.getElementById('graph-columns-layer');
    this.edgesLayer = document.getElementById('graph-edges-layer');
    this.nodesLayer = document.getElementById('graph-nodes-layer');
    this.labelsLayer = document.getElementById('graph-labels-layer');
    this.statusBadge = document.getElementById('graph-status-badge');
    this.clearBtn = document.getElementById('btn-clear-graph-selection');
    this.morphCard = document.getElementById('badge-morph-card');

    this.activeMorphKey = null;
    this.resizeRaf = null;

    this.bindEvents();
  }

  bindEvents() {
    this.clearBtn?.addEventListener('click', () => {
      this.closeMorphCard();
      this.store.clearRouteSelection();
    });

    this.viewport?.addEventListener('scroll', () => {
      this.closeMorphCard();
    });

    document.addEventListener('click', (e) => {
      if (!this.activeMorphKey) return;
      if (this.morphCard && this.morphCard.contains(e.target)) return;
      if (e.target.closest('.graph-label-pill')) return;
      this.closeMorphCard();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.activeMorphKey) {
        this.closeMorphCard();
      }
    });

    const scheduleRender = () => {
      if (this.resizeRaf) cancelAnimationFrame(this.resizeRaf);
      this.resizeRaf = requestAnimationFrame(() => {
        this.closeMorphCard();
        this.render(this.store.getSnapshot());
      });
    };

    if (typeof ResizeObserver !== 'undefined' && this.viewport) {
      const ro = new ResizeObserver(scheduleRender);
      ro.observe(this.viewport);
    }
    window.addEventListener('resize', scheduleRender);
    document.addEventListener('fullscreenchange', scheduleRender);
  }

  closeMorphCard() {
    this.activeMorphKey = null;
    if (this.morphCard) {
      this.morphCard.classList.add('hidden');
      this.morphCard.innerHTML = '';
    }
  }

  openMorphCard(labelData) {
    if (!this.morphCard || !this.viewport) return;
    const { seg, direction, placement } = labelData;

    if (this.activeMorphKey === labelData.uniqueKey) {
      this.closeMorphCard();
      return;
    }

    this.activeMorphKey = labelData.uniqueKey;
    const isOut = direction === 'outbound';
    const accentBorder = isOut ? 'border-emerald-500/60 shadow-emerald-500/15' : 'border-sky-500/60 shadow-sky-500/15';
    const dirBadge = isOut
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">ТУДА</span>'
      : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">ОБРАТНО</span>';

    const tMeta = TransportMeta[seg.transport] || TransportMeta[TransportType.FLIGHT];
    const fromHub = HubMeta[seg.fromType] || HubMeta.airport;
    const toHub = HubMeta[seg.toType] || HubMeta.airport;

    this.morphCard.className = `absolute z-20 w-[276px] rounded-2xl bg-slate-900/95 backdrop-blur-md border ${accentBorder} p-3.5 shadow-2xl transition-all duration-150`;
    this.morphCard.innerHTML = `
      <div class="flex items-center justify-between gap-2 mb-2">
        ${dirBadge}
        <span class="text-[11px] text-slate-400 font-medium">${tMeta.label}</span>
        <button type="button" id="btn-close-morph-card" class="text-slate-400 hover:text-white text-base leading-none px-1">×</button>
      </div>
      <div class="text-sm font-bold text-white mb-1">${escapeHtml(seg.carrier || tMeta.label)}</div>
      <div class="text-xs text-slate-300 flex items-center gap-1.5 flex-wrap mb-2">
        <span class="font-semibold text-slate-100">${escapeHtml(seg.from)}</span>
        <span class="text-[10px] text-slate-500">${fromHub.label}</span>
        <span class="text-slate-500">→</span>
        <span class="font-semibold text-slate-100">${escapeHtml(seg.to)}</span>
        <span class="text-[10px] text-slate-500">${toHub.label}</span>
      </div>
      ${
        seg.departTime || seg.arriveTime
          ? `<div class="text-[11px] text-slate-300 font-mono bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 mb-1.5">
              ${escapeHtml(seg.departTime || '—')} → ${escapeHtml(seg.arriveTime || '—')}
             </div>`
          : ''
      }
      ${
        seg.layoverAfterMinutes > 0
          ? `<div class="text-[11px] text-slate-300">Стыковка после плеча: <strong class="text-white">${formatDuration(seg.layoverAfterMinutes)}</strong></div>`
          : `<div class="text-[11px] text-slate-500">Конечный сегмент направления</div>`
      }
    `;

    this.morphCard.querySelector('#btn-close-morph-card')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeMorphCard();
    });

    const cardW = 276;
    const cardH = 164;
    const svgW = Number(this.svg.getAttribute('width')) || 1120;
    const svgH = GRAPH_CONSTANTS.HEIGHT;

    let left = placement.cx - cardW / 2;
    left = Math.max(12, Math.min(svgW - cardW - 12, left));

    let top = placement.box.y;
    if (top + cardH > svgH - 12) {
      top = Math.max(12, placement.box.y + LABEL_BOX.HEIGHT - cardH);
    }

    this.morphCard.style.left = `${left}px`;
    this.morphCard.style.top = `${top}px`;
    this.morphCard.classList.remove('hidden');
  }

  render(snapshot) {
    if (!this.svg || !this.viewport) return;
    const { activeTrip, uiState } = snapshot;
    if (!activeTrip) return;

    const viewportW = this.viewport.clientWidth;
    const geometry = buildGraphGeometry(activeTrip, viewportW);
    const { svgWidth, svgHeight, finishLevel, colBoundaries, nodePositions } = geometry;

    this.svg.setAttribute('width', svgWidth);
    this.svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    this.bgRect?.setAttribute('width', svgWidth);

    const selectedRoute = activeTrip.routes.find((r) => r.id === uiState.selectedRouteId) || null;
    if (this.statusBadge) {
      if (selectedRoute) {
        this.statusBadge.textContent = `Маршрут: ${selectedRoute.name}`;
        this.statusBadge.className =
          'text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 max-w-[260px] sm:max-w-[360px] truncate';
      } else if (uiState.filterNodeCode) {
        this.statusBadge.textContent = `Фильтр по узлу: ${uiState.filterNodeCode}`;
        this.statusBadge.className =
          'text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 max-w-[260px] sm:max-w-[360px] truncate';
      } else {
        this.statusBadge.textContent = `Все маршруты (${activeTrip.routes.length})`;
        this.statusBadge.className =
          'text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 max-w-[260px] sm:max-w-[360px] truncate';
      }
    }

    if (this.clearBtn) {
      this.clearBtn.classList.toggle('hidden', !selectedRoute);
    }

    this.zonesLayer.innerHTML = '';
    this.columnsLayer.innerHTML = '';
    this.edgesLayer.innerHTML = '';
    this.nodesLayer.innerHTML = '';
    this.labelsLayer.innerHTML = '';

    // 1. Render START & FINISH zones and column headers
    colBoundaries.forEach((col) => {
      const isStartCol = col.colIdx === 0;
      const isFinishCol = col.colIdx === finishLevel;

      if (isStartCol) {
        this.zonesLayer.appendChild(
          svgEl('rect', {
            x: col.leftEdge,
            y: 0,
            width: col.width,
            height: svgHeight,
            fill: 'url(#start-zone-grad)',
          })
        );
      } else if (isFinishCol) {
        this.zonesLayer.appendChild(
          svgEl('rect', {
            x: col.leftEdge,
            y: 0,
            width: col.width,
            height: svgHeight,
            fill: 'url(#finish-zone-grad)',
          })
        );
      }

      if (col.colIdx > 0) {
        this.columnsLayer.appendChild(
          svgEl('line', {
            x1: col.leftEdge,
            y1: 0,
            x2: col.leftEdge,
            y2: svgHeight,
            stroke: 'rgba(148, 163, 184, 0.14)',
            'stroke-width': 1,
            'stroke-dasharray': '4 4',
          })
        );
      }

      const labelCenterX = col.leftEdge + col.width / 2;
      if (isStartCol) {
        const pillW = 132;
        this.columnsLayer.appendChild(
          svgEl('rect', {
            x: labelCenterX - pillW / 2,
            y: 14,
            width: pillW,
            height: 22,
            rx: 11,
            fill: 'rgba(99, 102, 241, 0.18)',
            stroke: 'rgba(129, 140, 248, 0.45)',
            'stroke-width': 1,
          })
        );
        const txt = svgEl('text', {
          x: labelCenterX,
          y: 28.5,
          'text-anchor': 'middle',
          fill: '#c7d2fe',
          'font-size': '10',
          'font-weight': '700',
          'letter-spacing': '0.06em',
        });
        txt.textContent = `СТАРТ · ${(activeTrip.originCity || 'СТАРТ').toUpperCase()}`;
        this.columnsLayer.appendChild(txt);
      } else if (isFinishCol) {
        const pillW = 142;
        this.columnsLayer.appendChild(
          svgEl('rect', {
            x: labelCenterX - pillW / 2,
            y: 14,
            width: pillW,
            height: 22,
            rx: 11,
            fill: 'rgba(16, 185, 129, 0.18)',
            stroke: 'rgba(52, 211, 153, 0.45)',
            'stroke-width': 1,
          })
        );
        const txt = svgEl('text', {
          x: labelCenterX,
          y: 28.5,
          'text-anchor': 'middle',
          fill: '#a7f3d0',
          'font-size': '10',
          'font-weight': '700',
          'letter-spacing': '0.06em',
        });
        txt.textContent = `ФИНИШ · ${(activeTrip.destinationCity || 'ФИНИШ').toUpperCase()}`;
        this.columnsLayer.appendChild(txt);
      } else {
        const txt = svgEl('text', {
          x: labelCenterX,
          y: 28,
          'text-anchor': 'middle',
          fill: '#64748b',
          'font-size': '10',
          'font-weight': '700',
          'letter-spacing': '0.08em',
        });
        txt.textContent = `ХАБ ${col.colIdx}`;
        this.columnsLayer.appendChild(txt);
      }
    });

    // 2. Collect unique directed edges (uniform solid curves, no animations)
    const edgeRegistry = new Map();
    const activeNodesSet = new Set();

    activeTrip.routes.forEach((route) => {
      const isRouteSelected = selectedRoute && route.id === selectedRoute.id;
      const processSegs = (segs, dir) => {
        (segs || []).forEach((seg) => {
          const key = `${seg.from}__${seg.to}`;
          if (!edgeRegistry.has(key)) {
            edgeRegistry.set(key, {
              key,
              from: seg.from,
              to: seg.to,
              isActive: false,
              activeDirections: new Set(),
            });
          }
          const entry = edgeRegistry.get(key);
          if (isRouteSelected) {
            entry.isActive = true;
            entry.activeDirections.add(dir);
            activeNodesSet.add(seg.from);
            activeNodesSet.add(seg.to);
          }
        });
      };
      processSegs(route.outboundSegments, 'outbound');
      processSegs(route.inboundSegments, 'inbound');
    });

    const allEdgeCurves = [];
    edgeRegistry.forEach((edge) => {
      const srcNode = nodePositions.get(edge.from);
      const dstNode = nodePositions.get(edge.to);
      if (!srcNode || !dstNode) return;
      const curve = computeDirectedEdgeCurve(srcNode, dstNode);
      allEdgeCurves.push({ ...edge, curve });
    });

    const sortedEdges = [...allEdgeCurves].sort((a, b) => Number(a.isActive) - Number(b.isActive));

    sortedEdges.forEach((edge) => {
      const isDimmed = Boolean(selectedRoute) && !edge.isActive;
      const g = svgEl('g', {
        class: 'graph-edge-group',
        style: `opacity: ${isDimmed ? 0.2 : 1};`,
      });

      if (!edge.isActive) {
        g.appendChild(
          svgEl('path', {
            d: edge.curve.pathD,
            fill: 'none',
            stroke: '#334155',
            'stroke-width': 1.4,
            'stroke-linecap': 'butt',
            'marker-end': 'url(#arrow-muted)',
          })
        );
      } else {
        Array.from(edge.activeDirections).forEach((dir) => {
          const color = dir === 'outbound' ? '#10b981' : '#38bdf8';
          const marker = dir === 'outbound' ? 'url(#arrow-outbound)' : 'url(#arrow-inbound)';
          g.appendChild(
            svgEl('path', {
              d: edge.curve.pathD,
              fill: 'none',
              stroke: color,
              'stroke-width': 2.2,
              'stroke-linecap': 'butt',
              'marker-end': marker,
            })
          );
        });
      }

      this.edgesLayer.appendChild(g);
    });

    // 3. Render Hub Nodes (clean text without emojis)
    nodePositions.forEach((node) => {
      const isFiltered = uiState.filterNodeCode === node.code;
      const isUsedInSelected = !selectedRoute || activeNodesSet.has(node.code);
      const opacity = isFiltered || isUsedInSelected ? 1 : 0.35;

      const hubMeta = HubMeta[node.hubType] || HubMeta.airport;
      let strokeColor = '#334155';
      let strokeWidth = 1.5;
      if (isFiltered) {
        strokeColor = '#f59e0b';
        strokeWidth = 2.5;
      } else if (selectedRoute && activeNodesSet.has(node.code)) {
        strokeColor = node.isFinish ? '#10b981' : '#6366f1';
        strokeWidth = 2;
      } else if (node.isStart) {
        strokeColor = 'rgba(99, 102, 241, 0.65)';
      } else if (node.isFinish) {
        strokeColor = 'rgba(16, 185, 129, 0.55)';
      }

      const g = svgEl('g', {
        class: 'graph-node-group',
        style: `opacity: ${opacity};`,
        transform: `translate(${(node.x - node.w / 2).toFixed(1)}, ${(node.y - node.h / 2).toFixed(1)})`,
      });

      g.appendChild(
        svgEl('rect', {
          class: 'node-card-bg',
          x: 0,
          y: 0,
          width: node.w,
          height: node.h,
          rx: 13,
          fill: '#0f172a',
          stroke: strokeColor,
          'stroke-width': strokeWidth,
        })
      );

      const title = svgEl('text', {
        x: node.w / 2,
        y: 21,
        'text-anchor': 'middle',
        fill: '#f8fafc',
        'font-size': '13',
        'font-weight': '700',
        'font-family': 'JetBrains Mono, ui-monospace, SFMono-Regular, monospace',
      });
      title.textContent = node.code.length > 14 ? `${node.code.slice(0, 13)}…` : node.code;
      g.appendChild(title);

      const badgeW = 94;
      g.appendChild(
        svgEl('rect', {
          x: (node.w - badgeW) / 2,
          y: 28,
          width: badgeW,
          height: 17,
          rx: 8.5,
          fill: hubMeta.badgeBg,
        })
      );

      const sub = svgEl('text', {
        x: node.w / 2,
        y: 39.5,
        'text-anchor': 'middle',
        fill: hubMeta.badgeText,
        'font-size': '10',
        'font-weight': '600',
      });
      sub.textContent = hubMeta.label;
      g.appendChild(sub);

      g.addEventListener('click', () => {
        this.closeMorphCard();
        this.store.toggleHubFilter(node.code);
      });

      this.nodesLayer.appendChild(g);
    });

    // 4. Render Collision-Free Carrier Pills (with transport label, no emojis)
    if (selectedRoute) {
      const activeItems = [];
      const collectActive = (segs, dir) => {
        (segs || []).forEach((seg, idx) => {
          const srcNode = nodePositions.get(seg.from);
          const dstNode = nodePositions.get(seg.to);
          if (!srcNode || !dstNode) return;
          activeItems.push({
            uniqueKey: `${selectedRoute.id}_${dir}_${idx}`,
            seg,
            direction: dir,
            curve: computeDirectedEdgeCurve(srcNode, dstNode),
          });
        });
      };
      collectActive(selectedRoute.outboundSegments, 'outbound');
      collectActive(selectedRoute.inboundSegments, 'inbound');

      const placedLabels = placeSegmentLabels(activeItems, nodePositions, allEdgeCurves, svgWidth, svgHeight);

      placedLabels.forEach((item) => {
        const { seg, direction, placement } = item;
        const isOut = direction === 'outbound';
        const stroke = isOut ? '#10b981' : '#38bdf8';
        const textFill = isOut ? '#a7f3d0' : '#bae6fd';

        const group = svgEl('g', { class: 'graph-label-pill' });

        if (placement.dist > LABEL_BOX.LEADER_THRESHOLD) {
          group.appendChild(
            svgEl('line', {
              x1: placement.anchorX.toFixed(1),
              y1: placement.anchorY.toFixed(1),
              x2: placement.cx.toFixed(1),
              y2: placement.cy.toFixed(1),
              stroke,
              'stroke-width': 1.2,
              'stroke-dasharray': '3 3',
              opacity: 0.75,
            })
          );
          group.appendChild(
            svgEl('circle', {
              cx: placement.anchorX.toFixed(1),
              cy: placement.anchorY.toFixed(1),
              r: 2.5,
              fill: stroke,
            })
          );
        }

        group.appendChild(
          svgEl('rect', {
            x: placement.box.x.toFixed(1),
            y: placement.box.y.toFixed(1),
            width: LABEL_BOX.WIDTH,
            height: LABEL_BOX.HEIGHT,
            rx: 15,
            fill: '#090f1d',
            stroke,
            'stroke-width': 1.5,
          })
        );

        const rawTitle = formatCarrierPillText(seg.transport, seg.carrier);
        const clipped = rawTitle.length > 20 ? `${rawTitle.slice(0, 19)}…` : rawTitle;

        const labelText = svgEl('text', {
          x: placement.cx.toFixed(1),
          y: (placement.cy + 4).toFixed(1),
          'text-anchor': 'middle',
          fill: textFill,
          'font-size': '11',
          'font-weight': '600',
        });
        labelText.textContent = clipped;
        group.appendChild(labelText);

        group.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openMorphCard(item);
        });

        this.labelsLayer.appendChild(group);
      });
    }
  }
}
