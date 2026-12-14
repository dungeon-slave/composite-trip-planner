import { evalQuadBezier } from './graphLayout.js';

export const LABEL_BOX = Object.freeze({
  WIDTH: 148,
  HEIGHT: 30,
  LEADER_THRESHOLD: 22,
});

function rectsOverlap(a, b, pad = 4) {
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

function pointInRect(px, py, rect, pad = 3) {
  return (
    px >= rect.x - pad &&
    px <= rect.x + rect.w + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.h + pad
  );
}

/**
 * Candidate-based Point-Feature Label Placement with collision penalty scoring.
 * Evaluates 10 candidate positions along Bezier normals for each active segment,
 * avoiding hubs, other pills, active trajectories, and canvas boundaries.
 */
export function placeSegmentLabels(activeItems, nodePositions, allEdgeCurves, svgWidth, svgHeight) {
  const placedRects = [];
  const nodeBoxes = Array.from(nodePositions.values()).map((n) => ({
    x: n.x - n.w / 2,
    y: n.y - n.h / 2,
    w: n.w,
    h: n.h,
  }));

  // Sample points along active & background edges for intersection checks
  const activeSamples = [];
  const bgSamples = [];

  allEdgeCurves.forEach((edge) => {
    const targetArr = edge.isActive ? activeSamples : bgSamples;
    for (let s = 1; s <= 11; s++) {
      const t = s / 12;
      const pt = evalQuadBezier(edge.curve.startPt, edge.curve.ctrl, edge.curve.endPt, t);
      targetArr.push({ x: pt.x, y: pt.y, key: edge.key });
    }
  });

  const results = [];

  activeItems.forEach((item) => {
    const { curve } = item;
    const tValues = [0.5, 0.37, 0.63];
    const offsets = [
      { side: 1, dist: 22 },
      { side: 1, dist: 36 },
      { side: -1, dist: 24 },
      { side: -1, dist: 38 },
      { side: 1, dist: 50 },
    ];

    let bestPlacement = null;
    let bestScore = Infinity;

    tValues.forEach((t, tIdx) => {
      const anchor = evalQuadBezier(curve.startPt, curve.ctrl, curve.endPt, t);
      // Outward normal aligned with curve bend
      const rawNx = -anchor.ty;
      const rawNy = anchor.tx;
      const dot = rawNx * curve.bendNormal.nx + rawNy * curve.bendNormal.ny;
      const outNx = dot >= 0 ? rawNx : -rawNx;
      const outNy = dot >= 0 ? rawNy : -rawNy;

      offsets.forEach(({ side, dist }, oIdx) => {
        const cx = anchor.x + outNx * side * dist;
        const cy = anchor.y + outNy * side * dist;
        const box = {
          x: cx - LABEL_BOX.WIDTH / 2,
          y: cy - LABEL_BOX.HEIGHT / 2,
          w: LABEL_BOX.WIDTH,
          h: LABEL_BOX.HEIGHT,
        };

        let penalty = tIdx * 18 + oIdx * 12 + (side < 0 ? 15 : 0);

        // 1. Canvas boundary check
        if (
          box.x < 8 ||
          box.y < 46 ||
          box.x + box.w > svgWidth - 8 ||
          box.y + box.h > svgHeight - 8
        ) {
          penalty += 12000;
        }

        // 2. Hub node overlap check
        for (const nb of nodeBoxes) {
          if (rectsOverlap(box, nb, 6)) {
            penalty += 9000;
          }
        }

        // 3. Already placed segment pills overlap check
        for (const pb of placedRects) {
          if (rectsOverlap(box, pb, 5)) {
            penalty += 8000;
          }
        }

        // 4. Active trajectory overlap check
        for (const pt of activeSamples) {
          if (pointInRect(pt.x, pt.y, box, 4)) {
            penalty += 1400;
          }
        }

        // 5. Background edge overlap check
        for (const pt of bgSamples) {
          if (pointInRect(pt.x, pt.y, box, 2)) {
            penalty += 65;
          }
        }

        if (penalty < bestScore) {
          bestScore = penalty;
          bestPlacement = {
            box,
            cx,
            cy,
            anchorX: anchor.x,
            anchorY: anchor.y,
            dist,
          };
        }
      });
    });

    placedRects.push(bestPlacement.box);
    results.push({
      ...item,
      placement: bestPlacement,
    });
  });

  return results;
}
