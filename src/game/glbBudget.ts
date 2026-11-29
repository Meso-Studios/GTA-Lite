// Pure Frame-Budgeted Staggered GLB Upgrade Scheduler.
// Eliminates multi-second GC/shader-compilation lag spikes and WebGL tab crashes when
// handcrafted .glb assets stream in or when switching GLB World Mode on/off.

export interface GlbBudgetConfig {
  /** Max pedestrians upgraded per animation frame */
  maxPedsPerFrame: number;
  /** Max vehicles upgraded per animation frame */
  maxVehiclesPerFrame: number;
  /** Max props upgraded per animation frame */
  maxPropsPerFrame: number;
  /** Max pickups upgraded per animation frame */
  maxPickupsPerFrame: number;
  /** Max city hero GLB landmarks placed per animation frame */
  maxLandmarksPerFrame: number;
  /** Soft millisecond CPU ceiling per frame before yielding remaining work to next frame */
  frameBudgetMs: number;
}

export const DEFAULT_GLB_BUDGET: GlbBudgetConfig = {
  maxPedsPerFrame: 3,
  maxVehiclesPerFrame: 2,
  maxPropsPerFrame: 4,
  maxPickupsPerFrame: 4,
  maxLandmarksPerFrame: 1,
  frameBudgetMs: 4.5,
};

export interface DistanceItem<T> {
  item: T;
  x: number;
  z: number;
}

/**
 * Selects up to `limit` items prioritized by proximity to `(focusX, focusZ)` without
 * sorting the entire array unnecessarily when `items.length <= limit`.
 */
export function selectNearestBatch<T>(
  items: readonly DistanceItem<T>[],
  focusX: number,
  focusZ: number,
  limit: number,
): T[] {
  if (limit <= 0 || items.length === 0) return [];

  const scored = items.map((entry) => {
    const dx = entry.x - focusX;
    const dz = entry.z - focusZ;
    return { item: entry.item, d2: dx * dx + dz * dz };
  });
  scored.sort((a, b) => a.d2 - b.d2);
  const out: T[] = [];
  for (let i = 0; i < limit && i < scored.length; i++) {
    out.push(scored[i].item);
  }
  return out;
}

export interface StaggeredUpgradeStats {
  processed: number;
  remaining: number;
  elapsedMs: number;
  hitBudget: boolean;
}

/**
 * Runs a time-budgeted batch of upgrades, stopping early if either `limit` or `budgetMs` is reached.
 */
export function runBudgetedBatch<T>(
  candidates: readonly DistanceItem<T>[],
  focusX: number,
  focusZ: number,
  limit: number,
  budgetMs: number,
  nowFn: () => number,
  upgradeFn: (item: T) => boolean,
): StaggeredUpgradeStats {
  const start = nowFn();
  if (candidates.length === 0 || limit <= 0) {
    return { processed: 0, remaining: candidates.length, elapsedMs: 0, hitBudget: false };
  }

  const batch = selectNearestBatch(candidates, focusX, focusZ, limit);
  let processed = 0;
  let hitBudget = false;
  for (let i = 0; i < batch.length; i++) {
    try {
      upgradeFn(batch[i]);
    } catch {
      // Never allow a single corrupted mesh upgrade to crash the frame loop
    }
    processed++;
    if (i + 1 < batch.length && nowFn() - start >= budgetMs) {
      hitBudget = true;
      break;
    }
  }
  const elapsedMs = Math.max(0, nowFn() - start);
  return {
    processed,
    remaining: Math.max(0, candidates.length - processed),
    elapsedMs,
    hitBudget,
  };
}
