import { TransportType, detectHubType } from '../domain/enums.js';

export const GRAPH_CONSTANTS = Object.freeze({
  HEIGHT: 420,
  MIN_WIDTH: 880,
  NODE_W: 144,
  NODE_H: 52,
  EDGE_SIDE_PADDING: 24,
  ARROW_TIP_OFFSET: 14, // 10px arrowhead length + 4px clean gap outside node border
  ARROW_TAIL_OFFSET: 2,
});

/**
 * Computes topological column assignment, flush START/FINISH zones,
 * node coordinates, and deterministic quadratic Bezier trajectories.
 */
export function buildGraphGeometry(trip, viewportWidth) {
  const { HEIGHT, MIN_WIDTH, NODE_W, NODE_H, EDGE_SIDE_PADDING } = GRAPH_CONSTANTS;
  const svgWidth = Math.max(MIN_WIDTH, Math.floor(viewportWidth || 1120));

  const nodeMetaMap = new Map();
  const startSet = new Set();
  const finishSet = new Set();
  const forwardAdj = new Map();

  const registerNode = (code, typeHint, transportHint) => {
    const clean = String(code || '').trim();
    if (!clean) return;
    if (!nodeMetaMap.has(clean)) {
      nodeMetaMap.set(clean, {
        code: clean,
        hubType: typeHint || detectHubType(clean, transportHint),
      });
    } else if (typeHint) {
      nodeMetaMap.get(clean).hubType = typeHint;
    }
    if (!forwardAdj.has(clean)) forwardAdj.set(clean, new Set());
  };

  (trip.routes || []).forEach((route) => {
    const outSegs = route.outboundSegments || [];
    const inSegs = route.inboundSegments || [];

    if (outSegs.length > 0) {
      startSet.add(outSegs[0].from);
      finishSet.add(outSegs[outSegs.length - 1].to);
    }
    if (inSegs.length > 0) {
      finishSet.add(inSegs[0].from);
      startSet.add(inSegs[inSegs.length - 1].to);
    }

    outSegs.forEach((seg) => {
      registerNode(seg.from, seg.fromType, seg.transport);
      registerNode(seg.to, seg.toType, seg.transport);
      forwardAdj.get(seg.from).add(seg.to);
    });

    inSegs.forEach((seg) => {
      registerNode(seg.from, seg.fromType, seg.transport);
      registerNode(seg.to, seg.toType, seg.transport);
      forwardAdj.get(seg.to).add(seg.from);
    });
  });

  if (nodeMetaMap.size === 0) {
    const startLabel = trip.originCity || trip.originCode || 'Старт';
    const finishLabel = trip.destinationCity || trip.destinationCode || 'Финиш';
    registerNode(startLabel, null, TransportType.FLIGHT);
    registerNode(finishLabel, null, TransportType.FLIGHT);
    startSet.add(startLabel);
    finishSet.add(finishLabel);
  }

  const levels = new Map();
  startSet.forEach((code) => levels.set(code, 0));

  const maxIter = nodeMetaMap.size + 4;
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    forwardAdj.forEach((targets, src) => {
      if (!levels.has(src)) return;
      const srcLvl = levels.get(src);
      targets.forEach((dst) => {
        if (startSet.has(dst) || finishSet.has(dst)) return;
        const nextLvl = srcLvl + 1;
        if (!levels.has(dst) || levels.get(dst) < nextLvl) {
          levels.set(dst, nextLvl);
          changed = true;
        }
      });
    });
    if (!changed) break;
  }

  let maxIntermediate = 0;
  levels.forEach((lvl, code) => {
    if (!finishSet.has(code) && lvl > maxIntermediate) {
      maxIntermediate = lvl;
    }
  });

  nodeMetaMap.forEach((_, code) => {
    if (!levels.has(code) && !finishSet.has(code)) {
      levels.set(code, 1);
      if (maxIntermediate < 1) maxIntermediate = 1;
    }
  });

  const finishLevel = Math.max(1, maxIntermediate + 1);
  finishSet.forEach((code) => levels.set(code, finishLevel));

  const columns = new Map();
  for (let c = 0; c <= finishLevel; c++) columns.set(c, []);
  levels.forEach((lvl, code) => {
    columns.get(lvl).push(nodeMetaMap.get(code));
  });

  const halfW = NODE_W / 2;
  const firstColX = halfW + EDGE_SIDE_PADDING;
  const lastColX = svgWidth - halfW - EDGE_SIDE_PADDING;
  const usableSpan = Math.max(200, lastColX - firstColX);

  const getColumnCenterX = (colIdx) => {
    if (finishLevel === 0) return svgWidth / 2;
    if (colIdx === 0) return firstColX;
    if (colIdx === finishLevel) return lastColX;
    return firstColX + (usableSpan * colIdx) / finishLevel;
  };

  const colBoundaries = [];
  for (let c = 0; c <= finishLevel; c++) {
    const leftEdge = c === 0 ? 0 : (getColumnCenterX(c - 1) + getColumnCenterX(c)) / 2;
    const rightEdge = c === finishLevel ? svgWidth : (getColumnCenterX(c) + getColumnCenterX(c + 1)) / 2;
    colBoundaries.push({
      colIdx: c,
      centerX: getColumnCenterX(c),
      leftEdge,
      rightEdge,
      width: rightEdge - leftEdge,
    });
  }

  const nodePositions = new Map();
  const topHeaderMargin = 66;
  const bottomMargin = 26;
  const availableH = HEIGHT - topHeaderMargin - bottomMargin;

  columns.forEach((nodesInCol, colIdx) => {
    const cx = getColumnCenterX(colIdx);
    const count = nodesInCol.length;
    nodesInCol.forEach((nodeMeta, idx) => {
      const cy = topHeaderMargin + (availableH * (idx + 1)) / (count + 1);
      nodePositions.set(nodeMeta.code, {
        ...nodeMeta,
        colIdx,
        x: cx,
        y: cy,
        w: NODE_W,
        h: NODE_H,
        isStart: startSet.has(nodeMeta.code),
        isFinish: finishSet.has(nodeMeta.code),
      });
    });
  });

  return {
    svgWidth,
    svgHeight: HEIGHT,
    finishLevel,
    colBoundaries,
    nodePositions,
  };
}

export function getRectBoundaryPoint(cx, cy, halfW, halfH, ux, uy, margin = 0) {
  const absUx = Math.abs(ux);
  const absUy = Math.abs(uy);
  let dist = 0;

  if (absUx < 1e-6 && absUy < 1e-6) {
    dist = halfW;
  } else if (absUx * halfH > absUy * halfW) {
    dist = halfW / absUx;
  } else {
    dist = halfH / absUy;
  }

  const totalDist = dist + margin;
  return {
    x: cx + ux * totalDist,
    y: cy + uy * totalDist,
  };
}

export function evalQuadBezier(p0, ctrl, p2, t) {
  const mt = 1 - t;
  const x = mt * mt * p0.x + 2 * mt * t * ctrl.x + t * t * p2.x;
  const y = mt * mt * p0.y + 2 * mt * t * ctrl.y + t * t * p2.y;

  const dx = 2 * mt * (ctrl.x - p0.x) + 2 * t * (p2.x - ctrl.x);
  const dy = 2 * mt * (ctrl.y - p0.y) + 2 * t * (p2.y - ctrl.y);
  const len = Math.hypot(dx, dy) || 1;

  return {
    x,
    y,
    tx: dx / len,
    ty: dy / len,
  };
}

/**
 * Uniform clean arc for all directed edges (right-hand normal cleanly separates outbound & inbound).
 */
export function computeDirectedEdgeCurve(srcNode, dstNode) {
  const dx = dstNode.x - srcNode.x;
  const dy = dstNode.y - srcNode.y;
  const chordLen = Math.hypot(dx, dy) || 1;
  const ux = dx / chordLen;
  const uy = dy / chordLen;

  const nx = -uy;
  const ny = ux;

  const spanScale = Math.min(1.4, Math.max(0.85, chordLen / 280));
  const bend = 36 * spanScale;

  const midX = (srcNode.x + dstNode.x) / 2 + nx * bend;
  const midY = (srcNode.y + dstNode.y) / 2 + ny * bend;
  const ctrl = { x: midX, y: midY };

  const sdx = ctrl.x - srcNode.x;
  const sdy = ctrl.y - srcNode.y;
  const slen = Math.hypot(sdx, sdy) || 1;
  const startPt = getRectBoundaryPoint(
    srcNode.x,
    srcNode.y,
    srcNode.w / 2,
    srcNode.h / 2,
    sdx / slen,
    sdy / slen,
    GRAPH_CONSTANTS.ARROW_TAIL_OFFSET
  );

  const edx = dstNode.x - ctrl.x;
  const edy = dstNode.y - ctrl.y;
  const elen = Math.hypot(edx, edy) || 1;
  const endPt = getRectBoundaryPoint(
    dstNode.x,
    dstNode.y,
    dstNode.w / 2,
    dstNode.h / 2,
    -(edx / elen),
    -(edy / elen),
    GRAPH_CONSTANTS.ARROW_TIP_OFFSET
  );

  const pathD = `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}`;

  return {
    startPt,
    ctrl,
    endPt,
    pathD,
    bendNormal: { nx, ny },
  };
}
