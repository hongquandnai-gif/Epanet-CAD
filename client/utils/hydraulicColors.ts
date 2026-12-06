import type { EpanetNetwork, NetworkNode, SimulationResult, ThematicMetric, TimestepData } from '../../shared/epanetTypes';

export function formatSimTime(seconds: number): string {
  const totalMinutes = Math.floor(seconds / 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function mapHydraulicColor(value: number, min: number, max: number): string {
  const span = max - min;
  const t = span > 1e-6 ? Math.max(0, Math.min(1, (value - min) / span)) : 0.5;
  if (t < 0.25) return '#0EA5E9'; // Sky cyan
  if (t < 0.5) return '#10B981';  // Emerald
  if (t < 0.75) return '#F59E0B'; // Amber
  return '#EF4444';               // Crimson
}

export function getMetricMeta(
  metric: ThematicMetric,
  sim: SimulationResult | null
): { label: string; unit: string; target: 'node' | 'link' } {
  switch (metric) {
    case 'pressure':
      return { label: 'Áp lực nút', unit: sim?.pressureUnits || 'm', target: 'node' };
    case 'head':
      return { label: 'Cột áp thủy lực (HGL)', unit: sim?.headUnits || 'm', target: 'node' };
    case 'velocity':
      return { label: 'Vận tốc dòng chảy', unit: sim?.velocityUnits || 'm/s', target: 'link' };
    case 'flow':
      return { label: 'Lưu lượng đường ống', unit: sim?.flowUnits || 'LPS', target: 'link' };
    case 'headloss':
      return { label: 'Tổn thất cột áp', unit: sim?.headlossUnits || 'm/km', target: 'link' };
    case 'quality':
      return {
        label: sim?.chemName ? `Chất lượng (${sim.chemName})` : 'Chất lượng nước',
        unit: sim?.chemUnits || 'mg/L',
        target: 'node',
      };
  }
}

export function computeMetricBounds(
  metric: ThematicMetric,
  step: TimestepData | undefined
): { nodeMin: number; nodeMax: number; linkMin: number; linkMax: number } {
  if (!step) {
    return { nodeMin: 0, nodeMax: 100, linkMin: 0, linkMax: 10 };
  }

  const nodeVals = Object.values(step.nodes).map((n) =>
    metric === 'head' ? n.head : metric === 'quality' ? n.quality : n.pressure
  );
  const linkVals = Object.values(step.links).map((l) =>
    metric === 'flow'
      ? Math.abs(l.flow)
      : metric === 'headloss'
        ? Math.abs(l.headloss)
        : metric === 'quality'
          ? l.quality
          : Math.abs(l.velocity)
  );

  return {
    nodeMin: nodeVals.length ? Math.min(...nodeVals) : 0,
    nodeMax: nodeVals.length ? Math.max(...nodeVals) : 100,
    linkMin: linkVals.length ? Math.min(...linkVals) : 0,
    linkMax: linkVals.length ? Math.max(...linkVals) : 10,
  };
}

/**
 * Computes shortest connected path of nodes between startId and endId via BFS
 * for Hydraulic Grade Line (HGL) longitudinal profile plotting.
 */
export function findShortestNodePath(
  network: EpanetNetwork,
  startId: string,
  endId: string
): NetworkNode[] {
  if (!startId || !endId || startId === endId) return [];
  const adj = new Map<string, string[]>();
  for (const n of network.nodes) adj.set(n.id, []);
  for (const l of network.links) {
    adj.get(l.fromNode)?.push(l.toNode);
    adj.get(l.toNode)?.push(l.fromNode);
  }

  const queue: string[] = [startId];
  const parent = new Map<string, string | null>([[startId, null]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === endId) break;
    for (const next of adj.get(cur) || []) {
      if (!parent.has(next)) {
        parent.set(next, cur);
        queue.push(next);
      }
    }
  }

  if (!parent.has(endId)) return [];
  const nodeMap = new Map(network.nodes.map((n) => [n.id, n]));
  const ids: string[] = [];
  let walk: string | null = endId;
  while (walk !== null) {
    ids.push(walk);
    walk = parent.get(walk) ?? null;
  }
  ids.reverse();
  return ids.map((id) => nodeMap.get(id)!).filter(Boolean);
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
