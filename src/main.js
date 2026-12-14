import { TripStore } from './store/TripStore.js';
import { GraphView } from './graph/GraphView.js';
import { HeaderView } from './ui/HeaderView.js';
import { ToolbarView } from './ui/ToolbarView.js';
import { RouteCardView } from './ui/RouteCardView.js';
import { RouteModalView } from './ui/RouteModalView.js';

function createToastHelper() {
  const toastEl = document.getElementById('toast');
  let timer = null;
  return (message) => {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove('opacity-0', 'translate-y-2');
    toastEl.classList.add('opacity-100', 'translate-y-0');
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      toastEl.classList.add('opacity-0', 'translate-y-2');
      toastEl.classList.remove('opacity-100', 'translate-y-0');
    }, 2600);
  };
}

async function bootstrap() {
  const showToast = createToastHelper();
  const store = new TripStore();

  const graphView = new GraphView(store);
  const toolbarView = new ToolbarView(store);
  const routeModalView = new RouteModalView(store, { showToast });
  const routeCardView = new RouteCardView(store, {
    onEditRoute: (route) => routeModalView.openEdit(route),
    showToast,
  });
  const headerView = new HeaderView(store, {
    onOpenNewRoute: () => routeModalView.openNew(),
    showToast,
  });

  const renderAll = (snapshot) => {
    headerView.render(snapshot);
    if (!snapshot.activeTrip) return;
    const visibleCount = routeCardView.render(snapshot);
    toolbarView.render(snapshot, visibleCount);
    graphView.render(snapshot);
  };

  store.on('state:changed', renderAll);

  store.on('filter:changed', (snapshot) => {
    if (!snapshot.activeTrip) return;
    const visibleCount = routeCardView.render(snapshot);
    toolbarView.render(snapshot, visibleCount);
    graphView.render(snapshot);
  });

  store.on('selection:changed', (snapshot) => {
    if (!snapshot.activeTrip) return;
    routeCardView.updateSelectionHighlight(snapshot.uiState.selectedRouteId);
    graphView.render(snapshot);
  });

  store.on('direction:changed', ({ routeId, dir, snapshot }) => {
    if (!snapshot.activeTrip) return;
    routeCardView.applyCardDirectionInPlace(routeId, dir);
    const routes = snapshot.activeTrip.routes;
    const dirs = routes.map((r) => snapshot.uiState.cardDirections[r.id] || snapshot.uiState.globalDirection || 'outbound');
    const allSame = dirs.length > 0 && dirs.every((d) => d === dirs[0]);
    toolbarView.updateGlobalDirectionStyles(allSame ? dirs[0] : 'mixed');
  });

  store.on('direction:all-changed', ({ dir }) => {
    routeCardView.applyAllDirectionsInPlace(dir);
    toolbarView.updateGlobalDirectionStyles(dir);
  });

  await store.init();
}

bootstrap();
