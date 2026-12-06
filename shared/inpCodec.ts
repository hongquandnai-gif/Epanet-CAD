import type {
  CurveDef,
  EpanetNetwork,
  NetworkLink,
  NetworkNode,
  PatternDef,
  SimulationOptions,
  TimestepData,
} from './epanetTypes';

function stripComment(line: string): string {
  const idx = line.indexOf(';');
  return (idx >= 0 ? line.slice(0, idx) : line).trim();
}

function splitTokens(line: string): string[] {
  return line.trim().split(/\s+/).filter(Boolean);
}

export function createDefaultOptions(): SimulationOptions {
  return {
    units: 'LPS',
    headloss: 'H-W',
    duration: '24:00',
    hydraulicTimestep: '1:00',
    qualityTimestep: '0:05',
    patternTimestep: '2:00',
    reportTimestep: '1:00',
    demandMultiplier: 1.0,
    quality: 'Chlorine mg/L',
    pattern: '1',
    specificGravity: 1.0,
    viscosity: 1.0,
    trials: 40,
    accuracy: 0.001,
  };
}

export function parseInp(content: string): EpanetNetwork {
  const nodesMap = new Map<string, NetworkNode>();
  const linksMap = new Map<string, NetworkLink>();
  const patternsMap = new Map<string, PatternDef>();
  const curvesMap = new Map<string, CurveDef>();

  const titleLines: string[] = [];
  const controls: string[] = [];
  const rules: string[] = [];
  const reactions: string[] = [];
  const energy: string[] = [];
  const sources: string[] = [];
  const demands: string[] = [];
  const statusOverrides: string[] = [];
  const mixing: string[] = [];
  const extraOptionLines: string[] = [];
  const options = createDefaultOptions();

  let section = '';
  let lastCurveComment = '';

  const lines = content.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      section = trimmed.slice(1, -1).toUpperCase();
      lastCurveComment = '';
      continue;
    }

    if (section === 'CURVES' && trimmed.startsWith(';')) {
      const c = trimmed.slice(1).trim();
      if (!c.toUpperCase().startsWith('ID')) {
        lastCurveComment = c;
      }
      continue;
    }

    if (section === 'TITLE') {
      if (!trimmed.startsWith(';')) titleLines.push(trimmed);
      continue;
    }

    const clean = stripComment(rawLine);
    if (!clean) continue;

    const tok = splitTokens(clean);
    if (tok.length === 0) continue;

    switch (section) {
      case 'JUNCTIONS': {
        const id = tok[0];
        nodesMap.set(id, {
          id,
          kind: 'JUNCTION',
          x: 0,
          y: 0,
          elevation: parseFloat(tok[1]) || 0,
          baseDemand: parseFloat(tok[2]) || 0,
          pattern: tok[3] || '',
          head: 0,
          initLevel: 0,
          minLevel: 0,
          maxLevel: 0,
          diameter: 0,
          minVol: 0,
          volCurve: '',
          initQuality: 0,
        });
        break;
      }
      case 'RESERVOIRS': {
        const id = tok[0];
        const headVal = parseFloat(tok[1]) || 0;
        nodesMap.set(id, {
          id,
          kind: 'RESERVOIR',
          x: 0,
          y: 0,
          elevation: headVal,
          baseDemand: 0,
          pattern: tok[2] || '',
          head: headVal,
          initLevel: 0,
          minLevel: 0,
          maxLevel: 0,
          diameter: 0,
          minVol: 0,
          volCurve: '',
          initQuality: 0,
        });
        break;
      }
      case 'TANKS': {
        const id = tok[0];
        nodesMap.set(id, {
          id,
          kind: 'TANK',
          x: 0,
          y: 0,
          elevation: parseFloat(tok[1]) || 0,
          baseDemand: 0,
          pattern: '',
          head: 0,
          initLevel: parseFloat(tok[2]) || 10,
          minLevel: parseFloat(tok[3]) || 0,
          maxLevel: parseFloat(tok[4]) || 20,
          diameter: parseFloat(tok[5]) || 15,
          minVol: parseFloat(tok[6]) || 0,
          volCurve: tok[7] || '',
          initQuality: 0,
        });
        break;
      }
      case 'PIPES': {
        if (tok.length < 6) break;
        const id = tok[0];
        linksMap.set(id, {
          id,
          kind: 'PIPE',
          fromNode: tok[1],
          toNode: tok[2],
          length: parseFloat(tok[3]) || 100,
          diameter: parseFloat(tok[4]) || 150,
          roughness: parseFloat(tok[5]) || 100,
          minorLoss: parseFloat(tok[6]) || 0,
          status: tok[7] || 'Open',
          pumpParams: '',
          valveType: '',
          setting: 0,
          vertices: [],
        });
        break;
      }
      case 'PUMPS': {
        if (tok.length < 3) break;
        const id = tok[0];
        linksMap.set(id, {
          id,
          kind: 'PUMP',
          fromNode: tok[1],
          toNode: tok[2],
          length: 0,
          diameter: 0,
          roughness: 0,
          minorLoss: 0,
          status: 'Open',
          pumpParams: tok.slice(3).join(' '),
          valveType: '',
          setting: 0,
          vertices: [],
        });
        break;
      }
      case 'VALVES': {
        if (tok.length < 6) break;
        const id = tok[0];
        linksMap.set(id, {
          id,
          kind: 'VALVE',
          fromNode: tok[1],
          toNode: tok[2],
          length: 0,
          diameter: parseFloat(tok[3]) || 150,
          roughness: 0,
          minorLoss: parseFloat(tok[6]) || 0,
          status: 'Open',
          pumpParams: '',
          valveType: tok[4] || 'PRV',
          setting: parseFloat(tok[5]) || 0,
          vertices: [],
        });
        break;
      }
      case 'COORDINATES': {
        if (tok.length < 3) break;
        const n = nodesMap.get(tok[0]);
        if (n) {
          n.x = parseFloat(tok[1]) || 0;
          n.y = parseFloat(tok[2]) || 0;
        }
        break;
      }
      case 'VERTICES': {
        if (tok.length < 3) break;
        const l = linksMap.get(tok[0]);
        if (l) {
          l.vertices.push({ x: parseFloat(tok[1]) || 0, y: parseFloat(tok[2]) || 0 });
        }
        break;
      }
      case 'QUALITY': {
        if (tok.length < 2) break;
        const n = nodesMap.get(tok[0]);
        if (n) n.initQuality = parseFloat(tok[1]) || 0;
        break;
      }
      case 'PATTERNS': {
        const id = tok[0];
        const pat = patternsMap.get(id) ?? { id, multipliers: [] };
        for (let i = 1; i < tok.length; i++) {
          const val = parseFloat(tok[i]);
          if (!Number.isNaN(val)) pat.multipliers.push(val);
        }
        patternsMap.set(id, pat);
        break;
      }
      case 'CURVES': {
        if (tok.length < 3) break;
        const id = tok[0];
        const curve = curvesMap.get(id) ?? { id, comment: lastCurveComment, points: [] };
        curve.points.push({ x: parseFloat(tok[1]) || 0, y: parseFloat(tok[2]) || 0 });
        curvesMap.set(id, curve);
        break;
      }
      case 'CONTROLS':
        controls.push(clean);
        break;
      case 'RULES':
        rules.push(clean);
        break;
      case 'REACTIONS':
        reactions.push(clean);
        break;
      case 'ENERGY':
        energy.push(clean);
        break;
      case 'SOURCES':
        sources.push(clean);
        break;
      case 'DEMANDS':
        demands.push(clean);
        break;
      case 'STATUS':
        statusOverrides.push(clean);
        break;
      case 'MIXING':
        mixing.push(clean);
        break;
      case 'TIMES': {
        const key = tok[0].toUpperCase();
        const key2 = (tok[0] + ' ' + (tok[1] || '')).toUpperCase();
        if (key === 'DURATION') options.duration = tok.slice(1).join(' ');
        else if (key2 === 'HYDRAULIC TIMESTEP') options.hydraulicTimestep = tok.slice(2).join(' ');
        else if (key2 === 'QUALITY TIMESTEP') options.qualityTimestep = tok.slice(2).join(' ');
        else if (key2 === 'PATTERN TIMESTEP') options.patternTimestep = tok.slice(2).join(' ');
        else if (key2 === 'REPORT TIMESTEP') options.reportTimestep = tok.slice(2).join(' ');
        break;
      }
      case 'OPTIONS': {
        const key = tok[0].toUpperCase();
        const key2 = (tok[0] + ' ' + (tok[1] || '')).toUpperCase();
        if (key === 'UNITS') options.units = tok[1] || 'LPS';
        else if (key === 'HEADLOSS') options.headloss = tok[1] || 'H-W';
        else if (key === 'QUALITY') options.quality = tok.slice(1).join(' ');
        else if (key === 'PATTERN') options.pattern = tok[1] || '';
        else if (key === 'TRIALS') options.trials = parseInt(tok[1], 10) || 40;
        else if (key === 'ACCURACY') options.accuracy = parseFloat(tok[1]) || 0.001;
        else if (key === 'VISCOSITY') options.viscosity = parseFloat(tok[1]) || 1.0;
        else if (key2 === 'SPECIFIC GRAVITY') options.specificGravity = parseFloat(tok[2]) || 1.0;
        else if (key2 === 'DEMAND MULTIPLIER') options.demandMultiplier = parseFloat(tok[2]) || 1.0;
        else extraOptionLines.push(clean);
        break;
      }
      default:
        break;
    }
  }

  // Auto-layout if a network file had missing coordinates
  const nodes = Array.from(nodesMap.values());
  const allZero = nodes.length > 1 && nodes.every((n) => n.x === 0 && n.y === 0);
  if (allZero) {
    const cols = Math.ceil(Math.sqrt(nodes.length));
    nodes.forEach((n, i) => {
      n.x = (i % cols) * 100;
      n.y = Math.floor(i / cols) * 100;
    });
  }

  return {
    title: titleLines.join(' ') || 'EPANET Hydraulic Network',
    nodes,
    links: Array.from(linksMap.values()),
    patterns: Array.from(patternsMap.values()),
    curves: Array.from(curvesMap.values()),
    controls,
    rules,
    reactions,
    energy,
    sources,
    demands,
    statusOverrides,
    mixing,
    options,
    extraOptionLines,
  };
}

export function serializeInp(net: EpanetNetwork): string {
  const out: string[] = [];

  out.push('[TITLE]');
  out.push(` ${net.title || 'EpanetCAD Network'}`);
  out.push('');

  out.push('[JUNCTIONS]');
  out.push(';ID\tElev\tDemand\tPattern');
  for (const n of net.nodes.filter((x) => x.kind === 'JUNCTION')) {
    out.push(` ${n.id}\t${n.elevation}\t${n.baseDemand}\t${n.pattern || ''}\t;`);
  }
  out.push('');

  out.push('[RESERVOIRS]');
  out.push(';ID\tHead\tPattern');
  for (const n of net.nodes.filter((x) => x.kind === 'RESERVOIR')) {
    out.push(` ${n.id}\t${n.head}\t${n.pattern || ''}\t;`);
  }
  out.push('');

  out.push('[TANKS]');
  out.push(';ID\tElevation\tInitLevel\tMinLevel\tMaxLevel\tDiameter\tMinVol\tVolCurve');
  for (const n of net.nodes.filter((x) => x.kind === 'TANK')) {
    out.push(
      ` ${n.id}\t${n.elevation}\t${n.initLevel}\t${n.minLevel}\t${n.maxLevel}\t${n.diameter}\t${n.minVol || 0}\t${n.volCurve || ''}\t;`
    );
  }
  out.push('');

  out.push('[PIPES]');
  out.push(';ID\tNode1\tNode2\tLength\tDiameter\tRoughness\tMinorLoss\tStatus');
  for (const l of net.links.filter((x) => x.kind === 'PIPE')) {
    out.push(
      ` ${l.id}\t${l.fromNode}\t${l.toNode}\t${Math.max(0.1, l.length)}\t${Math.max(1, l.diameter)}\t${l.roughness}\t${l.minorLoss || 0}\t${l.status || 'Open'}\t;`
    );
  }
  out.push('');

  out.push('[PUMPS]');
  out.push(';ID\tNode1\tNode2\tParameters');
  for (const l of net.links.filter((x) => x.kind === 'PUMP')) {
    out.push(` ${l.id}\t${l.fromNode}\t${l.toNode}\t${l.pumpParams || 'POWER 15'}\t;`);
  }
  out.push('');

  out.push('[VALVES]');
  out.push(';ID\tNode1\tNode2\tDiameter\tType\tSetting\tMinorLoss');
  for (const l of net.links.filter((x) => x.kind === 'VALVE')) {
    out.push(
      ` ${l.id}\t${l.fromNode}\t${l.toNode}\t${l.diameter || 150}\t${l.valveType || 'PRV'}\t${l.setting}\t${l.minorLoss || 0}\t;`
    );
  }
  out.push('');

  if (net.demands.length > 0) {
    out.push('[DEMANDS]');
    net.demands.forEach((d) => out.push(` ${d}`));
    out.push('');
  }

  if (net.statusOverrides.length > 0) {
    out.push('[STATUS]');
    net.statusOverrides.forEach((s) => out.push(` ${s}`));
    out.push('');
  }

  if (net.patterns.length > 0) {
    out.push('[PATTERNS]');
    for (const pat of net.patterns) {
      for (let i = 0; i < pat.multipliers.length; i += 6) {
        out.push(` ${pat.id}\t${pat.multipliers.slice(i, i + 6).join('\t')}`);
      }
    }
    out.push('');
  }

  if (net.curves.length > 0) {
    out.push('[CURVES]');
    for (const curve of net.curves) {
      if (curve.comment) out.push(`;${curve.comment}`);
      for (const pt of curve.points) {
        out.push(` ${curve.id}\t${pt.x}\t${pt.y}`);
      }
    }
    out.push('');
  }

  if (net.controls.length > 0) {
    out.push('[CONTROLS]');
    net.controls.forEach((c) => out.push(` ${c}`));
    out.push('');
  }

  if (net.rules.length > 0) {
    out.push('[RULES]');
    net.rules.forEach((r) => out.push(` ${r}`));
    out.push('');
  }

  if (net.energy.length > 0) {
    out.push('[ENERGY]');
    net.energy.forEach((e) => out.push(` ${e}`));
    out.push('');
  }

  const qualNodes = net.nodes.filter((n) => n.initQuality > 0);
  if (qualNodes.length > 0) {
    out.push('[QUALITY]');
    for (const n of qualNodes) {
      out.push(` ${n.id}\t${n.initQuality}`);
    }
    out.push('');
  }

  if (net.sources.length > 0) {
    out.push('[SOURCES]');
    net.sources.forEach((s) => out.push(` ${s}`));
    out.push('');
  }

  if (net.reactions.length > 0) {
    out.push('[REACTIONS]');
    net.reactions.forEach((r) => out.push(` ${r}`));
    out.push('');
  }

  if (net.mixing.length > 0) {
    out.push('[MIXING]');
    net.mixing.forEach((m) => out.push(` ${m}`));
    out.push('');
  }

  out.push('[TIMES]');
  out.push(` Duration\t${net.options.duration || '24:00'}`);
  out.push(` Hydraulic Timestep\t${net.options.hydraulicTimestep || '1:00'}`);
  out.push(` Quality Timestep\t${net.options.qualityTimestep || '0:05'}`);
  out.push(` Pattern Timestep\t${net.options.patternTimestep || '2:00'}`);
  out.push(` Report Timestep\t${net.options.reportTimestep || '1:00'}`);
  out.push('');

  out.push('[REPORT]');
  out.push(' Status\tNo');
  out.push(' Summary\tNo');
  out.push('');

  out.push('[OPTIONS]');
  out.push(` Units\t${net.options.units || 'LPS'}`);
  out.push(` Headloss\t${net.options.headloss || 'H-W'}`);
  out.push(` Specific Gravity\t${net.options.specificGravity ?? 1.0}`);
  out.push(` Viscosity\t${net.options.viscosity ?? 1.0}`);
  out.push(` Trials\t${net.options.trials ?? 40}`);
  out.push(` Accuracy\t${net.options.accuracy ?? 0.001}`);
  out.push(` Demand Multiplier\t${net.options.demandMultiplier ?? 1.0}`);
  if (net.options.pattern && net.patterns.some((p) => p.id === net.options.pattern)) {
    out.push(` Pattern\t${net.options.pattern}`);
  }
  if (net.options.quality) {
    out.push(` Quality\t${net.options.quality}`);
  }
  for (const extra of net.extraOptionLines) {
    out.push(` ${extra}`);
  }
  out.push('');

  out.push('[COORDINATES]');
  for (const n of net.nodes) {
    out.push(` ${n.id}\t${n.x.toFixed(2)}\t${n.y.toFixed(2)}`);
  }
  out.push('');

  const linksWithVerts = net.links.filter((l) => l.vertices.length > 0);
  if (linksWithVerts.length > 0) {
    out.push('[VERTICES]');
    for (const l of linksWithVerts) {
      for (const v of l.vertices) {
        out.push(` ${l.id}\t${v.x.toFixed(2)}\t${v.y.toFixed(2)}`);
      }
    }
    out.push('');
  }

  out.push('[END]');
  return out.join('\n');
}

/**
 * Exports the EPANET network and optional hydraulic labels to a valid AutoCAD ASCII DXF file
 * that opens directly in AutoCAD, Civil 3D, BricsCAD, or ZWCAD.
 */
export function exportNetworkToDxf(net: EpanetNetwork, step?: TimestepData): string {
  const lines: string[] = [];
  const push = (code: number, value: string | number) => {
    lines.push(String(code), String(value));
  };

  push(0, 'SECTION');
  push(2, 'HEADER');
  push(9, '$ACADVER');
  push(1, 'AC1015');
  push(0, 'ENDSEC');

  push(0, 'SECTION');
  push(2, 'ENTITIES');

  const nodeMap = new Map(net.nodes.map((n) => [n.id, n]));
  const xs = net.nodes.map((n) => n.x);
  const ys = net.nodes.map((n) => n.y);
  const span = Math.max(
    10,
    Math.max(...xs, 10) - Math.min(...xs, 0),
    Math.max(...ys, 10) - Math.min(...ys, 0)
  );
  const nodeRadius = Math.max(0.4, span * 0.012);
  const textHeight = Math.max(0.5, span * 0.014);

  // Links as LINE segments on EPANET layers
  for (const link of net.links) {
    const n1 = nodeMap.get(link.fromNode);
    const n2 = nodeMap.get(link.toNode);
    if (!n1 || !n2) continue;

    const pts = [{ x: n1.x, y: n1.y }, ...link.vertices, { x: n2.x, y: n2.y }];
    const layer =
      link.kind === 'PUMP'
        ? 'EPANET_PUMPS'
        : link.kind === 'VALVE'
          ? 'EPANET_VALVES'
          : 'EPANET_PIPES';
    const color = link.kind === 'PUMP' ? 40 : link.kind === 'VALVE' ? 200 : 140;

    for (let i = 0; i < pts.length - 1; i++) {
      push(0, 'LINE');
      push(8, layer);
      push(62, color);
      push(10, pts[i].x.toFixed(4));
      push(20, pts[i].y.toFixed(4));
      push(30, '0.0');
      push(11, pts[i + 1].x.toFixed(4));
      push(21, pts[i + 1].y.toFixed(4));
      push(31, '0.0');
    }

    const mid = pts[Math.floor(pts.length / 2)];
    const prev = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];
    const mx = (mid.x + prev.x) / 2;
    const my = (mid.y + prev.y) / 2;
    const res = step?.links[link.id];
    const lbl = res
      ? `${link.id} Q=${Math.abs(res.flow).toFixed(1)} V=${res.velocity.toFixed(2)}`
      : `${link.id} D${link.diameter}`;

    push(0, 'TEXT');
    push(8, 'EPANET_LABELS');
    push(62, 7);
    push(10, mx.toFixed(4));
    push(20, (my + textHeight * 0.35).toFixed(4));
    push(30, '0.0');
    push(40, (textHeight * 0.8).toFixed(4));
    push(1, lbl);
  }

  // Nodes as CIRCLE + TEXT labels
  for (const node of net.nodes) {
    const color = node.kind === 'RESERVOIR' ? 3 : node.kind === 'TANK' ? 5 : 4;
    push(0, 'CIRCLE');
    push(8, 'EPANET_NODES');
    push(62, color);
    push(10, node.x.toFixed(4));
    push(20, node.y.toFixed(4));
    push(30, node.elevation.toFixed(4));
    push(40, (node.kind === 'JUNCTION' ? nodeRadius : nodeRadius * 1.45).toFixed(4));

    const res = step?.nodes[node.id];
    const lbl = res ? `${node.id} P=${res.pressure.toFixed(1)}` : node.id;

    push(0, 'TEXT');
    push(8, 'EPANET_LABELS');
    push(62, color);
    push(10, (node.x + nodeRadius * 1.3).toFixed(4));
    push(20, (node.y + nodeRadius * 0.8).toFixed(4));
    push(30, '0.0');
    push(40, textHeight.toFixed(4));
    push(1, lbl);
  }

  push(0, 'ENDSEC');
  push(0, 'EOF');
  return lines.join('\n');
}
