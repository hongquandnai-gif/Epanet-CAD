export type NodeKind = 'JUNCTION' | 'RESERVOIR' | 'TANK';
export type LinkKind = 'PIPE' | 'PUMP' | 'VALVE';

export type ThematicMetric =
  | 'pressure'
  | 'head'
  | 'velocity'
  | 'flow'
  | 'headloss'
  | 'quality';

export interface NetworkNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  elevation: number;
  baseDemand: number;
  pattern: string;
  // Reservoir
  head: number;
  // Tank
  initLevel: number;
  minLevel: number;
  maxLevel: number;
  diameter: number;
  minVol: number;
  volCurve: string;
  // Quality
  initQuality: number;
}

export interface NetworkLink {
  id: string;
  kind: LinkKind;
  fromNode: string;
  toNode: string;
  length: number;
  diameter: number;
  roughness: number;
  minorLoss: number;
  status: string;
  // Pump
  pumpParams: string;
  // Valve
  valveType: string;
  setting: number;
  // Geometry
  vertices: Array<{ x: number; y: number }>;
}

export interface PatternDef {
  id: string;
  multipliers: number[];
}

export interface CurveDef {
  id: string;
  comment: string;
  points: Array<{ x: number; y: number }>;
}

export interface SimulationOptions {
  units: string;
  headloss: string;
  duration: string;
  hydraulicTimestep: string;
  qualityTimestep: string;
  patternTimestep: string;
  reportTimestep: string;
  demandMultiplier: number;
  quality: string;
  pattern: string;
  specificGravity: number;
  viscosity: number;
  trials: number;
  accuracy: number;
}

export interface EpanetNetwork {
  title: string;
  nodes: NetworkNode[];
  links: NetworkLink[];
  patterns: PatternDef[];
  curves: CurveDef[];
  controls: string[];
  rules: string[];
  reactions: string[];
  energy: string[];
  sources: string[];
  demands: string[];
  statusOverrides: string[];
  mixing: string[];
  options: SimulationOptions;
  extraOptionLines: string[];
}

export interface NodeStepResult {
  type: string;
  demand: number;
  head: number;
  pressure: number;
  quality: number;
  elevation: number;
  level?: number;
}

export interface LinkStepResult {
  type: string;
  flow: number;
  velocity: number;
  headloss: number;
  status: number;
  setting: number;
  quality: number;
  energy?: number;
}

export interface TimestepData {
  time: number;
  nodes: Record<string, NodeStepResult>;
  links: Record<string, LinkStepResult>;
}

export interface SimulationResult {
  ok: boolean;
  errorCode?: number;
  error?: string;
  version?: string;
  flowUnits?: string;
  isMetric?: boolean;
  pressureUnits?: string;
  headUnits?: string;
  velocityUnits?: string;
  headlossUnits?: string;
  qualType?: string;
  chemName?: string;
  chemUnits?: string;
  duration?: number;
  hydStep?: number;
  reportStep?: number;
  warningCode?: number;
  warning?: string;
  stats?: {
    iterations: number;
    relativeError: number;
    maxHeadError: number;
    maxFlowChange: number;
  };
  timesteps: TimestepData[];
}

export interface PluginSourceFile {
  path: string;
  language: string;
  description: string;
  content: string;
}
