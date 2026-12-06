import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Terminal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  EpanetNetwork,
  NetworkLink,
  NetworkNode,
  SimulationResult,
  ThematicMetric,
  TimestepData,
} from '../../shared/epanetTypes';
import {
  computeMetricBounds,
  formatSimTime,
  getMetricMeta,
  mapHydraulicColor,
} from '../utils/hydraulicColors';

export type CadTool =
  | 'select'
  | 'junction'
  | 'reservoir'
  | 'tank'
  | 'pipe'
  | 'pump'
  | 'valve'
  | 'delete';

export interface SelectionState {
  kind: 'node' | 'link';
  id: string;
}

interface CadViewportProps {
  network: EpanetNetwork;
  simulation: SimulationResult | null;
  timestepIdx: number;
  onTimestepChange: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  activeTool: CadTool;
  onToolChange: (tool: CadTool) => void;
  metric: ThematicMetric;
  showLabels: boolean;
  showFlowArrows: boolean;
  selection: SelectionState | null;
  onSelect: (sel: SelectionState | null) => void;
  onAddNode: (kind: NetworkNode['kind'], x: number, y: number) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onAddLink: (kind: NetworkLink['kind'], fromId: string, toId: string) => void;
  onDeleteItem: (kind: 'node' | 'link', id: string) => void;
  onExecuteCommand: (cmd: string) => string;
  commandLog: string[];
}

interface ViewBoxState {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export const CadViewport: React.FC<CadViewportProps> = ({
  network,
  simulation,
  timestepIdx,
  onTimestepChange,
  isPlaying,
  onTogglePlay,
  activeTool,
  metric,
  showLabels,
  showFlowArrows,
  selection,
  onSelect,
  onAddNode,
  onMoveNode,
  onAddLink,
  onDeleteItem,
  onExecuteCommand,
  commandLog,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pendingLinkStart, setPendingLinkStart] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panAnchorRef = useRef<{ clientX: number; clientY: number; vb: ViewBoxState } | null>(null);
  const [cmdInput, setCmdInput] = useState('');

  const computeExtents = useCallback((net: EpanetNetwork): ViewBoxState => {
    if (net.nodes.length === 0) {
      return { minX: -20, minY: -20, width: 140, height: 100 };
    }
    const xs = net.nodes.map((n) => n.x);
    const ys = net.nodes.map((n) => -n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(20, maxX - minX);
    const spanY = Math.max(20, maxY - minY);
    const padX = spanX * 0.18;
    const padY = spanY * 0.22;
    return {
      minX: minX - padX,
      minY: minY - padY,
      width: spanX + padX * 2,
      height: spanY + padY * 2,
    };
  }, []);

  const [viewBox, setViewBox] = useState<ViewBoxState>(() => computeExtents(network));

  // Auto-zoom when switching networks (detected by title or node count jump)
  const networkSignature = `${network.title}:${network.nodes[0]?.id ?? ''}`;
  useEffect(() => {
    setViewBox(computeExtents(network));
    setPendingLinkStart(null);
  }, [networkSignature, computeExtents]);

  useEffect(() => {
    if (activeTool !== 'pipe' && activeTool !== 'pump' && activeTool !== 'valve') {
      setPendingLinkStart(null);
    }
  }, [activeTool]);

  const currentStep: TimestepData | undefined = simulation?.timesteps?.[timestepIdx];
  const bounds = useMemo(() => computeMetricBounds(metric, currentStep), [metric, currentStep]);
  const metricMeta = useMemo(() => getMetricMeta(metric, simulation), [metric, simulation]);

  const nodeMap = useMemo(() => new Map(network.nodes.map((n) => [n.id, n])), [network.nodes]);

  const scaleFactor = useMemo(() => {
    return Math.max(viewBox.width, viewBox.height) / 100;
  }, [viewBox.width, viewBox.height]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
      // PreserveAspectRatio xMidYMid meet math
      const scaleX = rect.width / viewBox.width;
      const scaleY = rect.height / viewBox.height;
      const scale = Math.min(scaleX, scaleY);
      const renderedW = viewBox.width * scale;
      const renderedH = viewBox.height * scale;
      const offsetX = (rect.width - renderedW) / 2;
      const offsetY = (rect.height - renderedH) / 2;

      const svgX = viewBox.minX + (clientX - rect.left - offsetX) / scale;
      const svgY = viewBox.minY + (clientY - rect.top - offsetY) / scale;
      return { x: Number(svgX.toFixed(2)), y: Number((-svgY).toFixed(2)) };
    },
    [viewBox]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.14 : 0.88;
    const world = clientToWorld(e.clientX, e.clientY);
    const svgPtX = world.x;
    const svgPtY = -world.y;
    setViewBox((prev) => {
      const newW = Math.max(5, Math.min(500000, prev.width * factor));
      const newH = Math.max(5, Math.min(500000, prev.height * factor));
      const ratioX = (svgPtX - prev.minX) / prev.width;
      const ratioY = (svgPtY - prev.minY) / prev.height;
      return {
        minX: svgPtX - ratioX * newW,
        minY: svgPtY - ratioY * newH,
        width: newW,
        height: newH,
      };
    });
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && activeTool === 'select' && e.target === svgRef.current)) {
      setIsPanning(true);
      panAnchorRef.current = { clientX: e.clientX, clientY: e.clientY, vb: viewBox };
      if (e.target === svgRef.current && e.button === 0) {
        onSelect(null);
      }
      return;
    }

    if (e.button === 0 && (activeTool === 'junction' || activeTool === 'reservoir' || activeTool === 'tank')) {
      const world = clientToWorld(e.clientX, e.clientY);
      const kind: NetworkNode['kind'] =
        activeTool === 'reservoir' ? 'RESERVOIR' : activeTool === 'tank' ? 'TANK' : 'JUNCTION';
      onAddNode(kind, world.x, world.y);
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    setCursorCoords(world);

    if (draggingNodeId) {
      onMoveNode(draggingNodeId, world.x, world.y);
      return;
    }

    if (isPanning && panAnchorRef.current && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const { clientX, clientY, vb } = panAnchorRef.current;
      const scale = Math.min(rect.width / vb.width, rect.height / vb.height);
      const dx = (e.clientX - clientX) / scale;
      const dy = (e.clientY - clientY) / scale;
      setViewBox({
        ...vb,
        minX: vb.minX - dx,
        minY: vb.minY - dy,
      });
    }
  };

  const handleSvgMouseUp = () => {
    setIsPanning(false);
    setDraggingNodeId(null);
    panAnchorRef.current = null;
  };

  const handleNodeClick = (e: React.MouseEvent, node: NetworkNode) => {
    e.stopPropagation();
    if (activeTool === 'delete') {
      onDeleteItem('node', node.id);
      return;
    }
    if (activeTool === 'pipe' || activeTool === 'pump' || activeTool === 'valve') {
      if (!pendingLinkStart) {
        setPendingLinkStart(node.id);
      } else if (pendingLinkStart !== node.id) {
        const kind: NetworkLink['kind'] =
          activeTool === 'pump' ? 'PUMP' : activeTool === 'valve' ? 'VALVE' : 'PIPE';
        onAddLink(kind, pendingLinkStart, node.id);
        setPendingLinkStart(null);
      } else {
        setPendingLinkStart(null);
      }
      return;
    }
    onSelect({ kind: 'node', id: node.id });
  };

  const handleLinkClick = (e: React.MouseEvent, link: NetworkLink) => {
    e.stopPropagation();
    if (activeTool === 'delete') {
      onDeleteItem('link', link.id);
      return;
    }
    onSelect({ kind: 'link', id: link.id });
  };

  const zoomBy = (factor: number) => {
    setViewBox((prev) => {
      const cx = prev.minX + prev.width / 2;
      const cy = prev.minY + prev.height / 2;
      const nw = prev.width * factor;
      const nh = prev.height * factor;
      return { minX: cx - nw / 2, minY: cy - nh / 2, width: nw, height: nh };
    });
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmdInput.trim();
    if (!trimmed) return;
    if (trimmed.toUpperCase() === 'EPANET_ZOOM' || trimmed.toUpperCase() === 'ZE') {
      setViewBox(computeExtents(network));
    }
    onExecuteCommand(trimmed);
    setCmdInput('');
  };

  // Adaptive CAD grid step
  const gridStep = useMemo(() => {
    const raw = Math.max(viewBox.width, viewBox.height) / 14;
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(0.01, raw))));
    const norm = raw / pow;
    if (norm < 2) return pow;
    if (norm < 5) return pow * 2;
    return pow * 5;
  }, [viewBox.width, viewBox.height]);

  const gridLines = useMemo(() => {
    const vLines: number[] = [];
    const hLines: number[] = [];
    const startX = Math.floor(viewBox.minX / gridStep) * gridStep;
    const endX = viewBox.minX + viewBox.width;
    for (let x = startX; x <= endX; x += gridStep) {
      if (vLines.length > 60) break;
      vLines.push(x);
    }
    const startY = Math.floor(viewBox.minY / gridStep) * gridStep;
    const endY = viewBox.minY + viewBox.height;
    for (let y = startY; y <= endY; y += gridStep) {
      if (hLines.length > 60) break;
      hLines.push(y);
    }
    return { vLines, hLines };
  }, [viewBox, gridStep]);

  const nodeRadius = scaleFactor * 1.15;
  const strokeWidth = scaleFactor * 0.42;
  const fontSize = scaleFactor * 1.55;
  const totalSteps = simulation?.timesteps?.length ?? 0;

  return (
    <div className="flex flex-col flex-1 min-w-0 h-full bg-slate-100 dark:bg-[#090C11] relative select-none">
      {/* Main Interactive CAD Canvas */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <svg
          ref={svgRef}
          className={`w-full h-full block ${
            activeTool === 'select'
              ? isPanning
                ? 'cursor-grabbing'
                : 'cursor-crosshair'
              : 'cursor-crosshair'
          }`}
          viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
          preserveAspectRatio="xMidYMid meet"
          onWheel={handleWheel}
          onMouseDown={handleSvgMouseDown}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={handleSvgMouseUp}
        >
          {/* CAD Grid */}
          <g className="pointer-events-none">
            {gridLines.vLines.map((x) => (
              <line
                key={`vx-${x}`}
                x1={x}
                y1={viewBox.minY}
                x2={x}
                y2={viewBox.minY + viewBox.height}
                stroke="currentColor"
                className="text-slate-300/60 dark:text-slate-800/70"
                strokeWidth={scaleFactor * 0.08}
              />
            ))}
            {gridLines.hLines.map((y) => (
              <line
                key={`hy-${y}`}
                x1={viewBox.minX}
                y1={y}
                x2={viewBox.minX + viewBox.width}
                y2={y}
                stroke="currentColor"
                className="text-slate-300/60 dark:text-slate-800/70"
                strokeWidth={scaleFactor * 0.08}
              />
            ))}
          </g>

          {/* Pending link preview rubber-band */}
          {pendingLinkStart && nodeMap.get(pendingLinkStart) && (
            <line
              x1={nodeMap.get(pendingLinkStart)!.x}
              y1={-nodeMap.get(pendingLinkStart)!.y}
              x2={cursorCoords.x}
              y2={-cursorCoords.y}
              stroke="#38BDF8"
              strokeWidth={strokeWidth * 0.9}
              strokeDasharray={`${scaleFactor * 1.1} ${scaleFactor * 0.7}`}
              className="pointer-events-none"
            />
          )}

          {/* Links (Pipes, Pumps, Valves) */}
          <g>
            {network.links.map((link) => {
              const n1 = nodeMap.get(link.fromNode);
              const n2 = nodeMap.get(link.toNode);
              if (!n1 || !n2) return null;

              const pts = [
                { x: n1.x, y: -n1.y },
                ...link.vertices.map((v) => ({ x: v.x, y: -v.y })),
                { x: n2.x, y: -n2.y },
              ];
              const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ');

              const res = currentStep?.links[link.id];
              const isSelected = selection?.kind === 'link' && selection.id === link.id;
              const isClosed = res ? res.status === 0 : link.status.toUpperCase() === 'CLOSED';

              let color = '#38BDF8';
              if (isClosed) {
                color = '#64748B';
              } else if (res) {
                const metricVal =
                  metric === 'flow'
                    ? Math.abs(res.flow)
                    : metric === 'headloss'
                      ? Math.abs(res.headloss)
                      : metric === 'quality'
                        ? res.quality
                        : Math.abs(res.velocity);
                color = mapHydraulicColor(metricVal, bounds.linkMin, bounds.linkMax);
              } else if (link.kind === 'PUMP') {
                color = '#F59E0B';
              } else if (link.kind === 'VALVE') {
                color = '#A855F7';
              }

              const midIdx = Math.floor(pts.length / 2);
              const pA = pts[Math.max(0, midIdx - 1)];
              const pB = pts[midIdx];
              const mx = (pA.x + pB.x) / 2;
              const my = (pA.y + pB.y) / 2;
              const flowDir = res && res.flow < 0 ? -1 : 1;
              const angleRad = Math.atan2(
                (pB.y - pA.y) * flowDir,
                (pB.x - pA.x) * flowDir
              );
              const angleDeg = (angleRad * 180) / Math.PI;

              return (
                <g
                  key={link.id}
                  onClick={(e) => handleLinkClick(e, link)}
                  className="cursor-pointer"
                >
                  {/* Wide transparent hit target */}
                  <polyline
                    points={pointsAttr}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={strokeWidth * 4.5}
                  />
                  {/* Selection halo */}
                  {isSelected && (
                    <polyline
                      points={pointsAttr}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity={0.65}
                      strokeWidth={strokeWidth * 2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <polyline
                    points={pointsAttr}
                    fill="none"
                    stroke={color}
                    strokeWidth={link.kind === 'PUMP' ? strokeWidth * 1.35 : strokeWidth}
                    strokeDasharray={isClosed ? `${scaleFactor * 1.1} ${scaleFactor * 0.8}` : undefined}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Pump symbol */}
                  {link.kind === 'PUMP' && (
                    <g transform={`translate(${mx}, ${my})`}>
                      <circle
                        r={nodeRadius * 1.15}
                        fill="#11161E"
                        stroke="#F59E0B"
                        strokeWidth={strokeWidth * 0.75}
                      />
                      <polygon
                        points={`${-nodeRadius * 0.45},${-nodeRadius * 0.5} ${nodeRadius * 0.65},0 ${-nodeRadius * 0.45},${nodeRadius * 0.5}`}
                        fill="#F59E0B"
                        transform={`rotate(${angleDeg})`}
                      />
                    </g>
                  )}

                  {/* Valve bowtie symbol */}
                  {link.kind === 'VALVE' && (
                    <g transform={`translate(${mx}, ${my}) rotate(${angleDeg})`}>
                      <polygon
                        points={`${-nodeRadius},${-nodeRadius * 0.65} 0,0 ${-nodeRadius},${nodeRadius * 0.65}`}
                        fill="#A855F7"
                      />
                      <polygon
                        points={`${nodeRadius},${-nodeRadius * 0.65} 0,0 ${nodeRadius},${nodeRadius * 0.65}`}
                        fill="#A855F7"
                      />
                    </g>
                  )}

                  {/* Flow direction chevron */}
                  {showFlowArrows && link.kind === 'PIPE' && res && Math.abs(res.flow) > 0.01 && (
                    <polygon
                      points={`${-scaleFactor * 0.75},${-scaleFactor * 0.55} ${scaleFactor * 0.85},0 ${-scaleFactor * 0.75},${scaleFactor * 0.55}`}
                      fill={color}
                      transform={`translate(${mx}, ${my}) rotate(${angleDeg})`}
                      className="pointer-events-none"
                    />
                  )}

                  {/* Link CAD Label */}
                  {showLabels && (
                    <text
                      x={mx}
                      y={my - scaleFactor * 1.0}
                      fontSize={fontSize * 0.85}
                      textAnchor="middle"
                      className="fill-slate-700 dark:fill-slate-300 font-mono pointer-events-none"
                    >
                      {res
                        ? `${link.id} · ${
                            metric === 'flow'
                              ? `${Math.abs(res.flow).toFixed(1)}`
                              : metric === 'headloss'
                                ? `${res.headloss.toFixed(2)}`
                                : `${res.velocity.toFixed(2)}`
                          }`
                        : link.id}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* Nodes (Junctions, Reservoirs, Tanks) */}
          <g>
            {network.nodes.map((node) => {
              const sx = node.x;
              const sy = -node.y;
              const res = currentStep?.nodes[node.id];
              const isSelected = selection?.kind === 'node' && selection.id === node.id;
              const isPendingStart = pendingLinkStart === node.id;

              let fill = '#0EA5E9';
              if (res) {
                const val =
                  metric === 'head'
                    ? res.head
                    : metric === 'quality'
                      ? res.quality
                      : res.pressure;
                fill = mapHydraulicColor(val, bounds.nodeMin, bounds.nodeMax);
              } else if (node.kind === 'RESERVOIR') {
                fill = '#10B981';
              } else if (node.kind === 'TANK') {
                fill = '#38BDF8';
              }

              return (
                <g
                  key={node.id}
                  transform={`translate(${sx}, ${sy})`}
                  onClick={(e) => handleNodeClick(e, node)}
                  onMouseDown={(e) => {
                    if (e.button === 0 && activeTool === 'select') {
                      e.stopPropagation();
                      setDraggingNodeId(node.id);
                      onSelect({ kind: 'node', id: node.id });
                    }
                  }}
                  className="cursor-pointer"
                >
                  {(isSelected || isPendingStart) && (
                    <circle
                      r={nodeRadius * 1.9}
                      fill="none"
                      stroke={isPendingStart ? '#38BDF8' : '#FFFFFF'}
                      strokeWidth={strokeWidth * 0.75}
                      strokeDasharray={isPendingStart ? `${scaleFactor * 0.7} ${scaleFactor * 0.5}` : undefined}
                    />
                  )}

                  {node.kind === 'RESERVOIR' ? (
                    <rect
                      x={-nodeRadius * 1.35}
                      y={-nodeRadius * 1.35}
                      width={nodeRadius * 2.7}
                      height={nodeRadius * 2.7}
                      rx={nodeRadius * 0.25}
                      fill={fill}
                      stroke="#090C11"
                      strokeWidth={strokeWidth * 0.5}
                    />
                  ) : node.kind === 'TANK' ? (
                    <polygon
                      points={`0,${-nodeRadius * 1.5} ${nodeRadius * 1.4},${-nodeRadius * 0.6} ${nodeRadius * 1.4},${nodeRadius * 1.2} ${-nodeRadius * 1.4},${nodeRadius * 1.2} ${-nodeRadius * 1.4},${-nodeRadius * 0.6}`}
                      fill={fill}
                      stroke="#090C11"
                      strokeWidth={strokeWidth * 0.5}
                    />
                  ) : (
                    <circle
                      r={nodeRadius}
                      fill={fill}
                      stroke="#090C11"
                      strokeWidth={strokeWidth * 0.45}
                    />
                  )}

                  {showLabels && (
                    <text
                      x={nodeRadius * 1.55}
                      y={-nodeRadius * 0.8}
                      fontSize={fontSize}
                      className="fill-slate-900 dark:fill-slate-100 font-mono pointer-events-none"
                    >
                      {res
                        ? `${node.id} (${
                            metric === 'head'
                              ? res.head.toFixed(1)
                              : metric === 'quality'
                                ? res.quality.toFixed(2)
                                : res.pressure.toFixed(1)
                          })`
                        : node.id}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Top-Left Drawing Hint / Active Mode */}
        <div className="absolute top-3 left-3 flex items-center gap-3 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#11161E]/90 text-xs text-slate-600 dark:text-slate-300 backdrop-blur-sm">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {activeTool === 'select' && 'Chọn / Kéo nút / Giữ nền kéo vùng nhìn'}
            {activeTool === 'junction' && 'Nhấp vào bản vẽ để đặt Nút (Junction)'}
            {activeTool === 'reservoir' && 'Nhấp vào bản vẽ để đặt Hồ chứa (Reservoir)'}
            {activeTool === 'tank' && 'Nhấp vào bản vẽ để đặt Bể chứa (Tank)'}
            {(activeTool === 'pipe' || activeTool === 'pump' || activeTool === 'valve') &&
              (pendingLinkStart
                ? `Đã chọn nút đầu ${pendingLinkStart} — nhấp nút cuối để nối`
                : 'Nhấp nút đầu rồi nhấp nút cuối để vẽ tuyến mới')}
            {activeTool === 'delete' && 'Nhấp vào Nút hoặc Ống cần xóa'}
          </span>
        </div>

        {/* Top-Right CAD Zoom Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1 p-1 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#11161E]/90 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            title="Phóng to"
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            title="Thu nhỏ"
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewBox(computeExtents(network))}
            title="Zoom Extents (ZE)"
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom-Left Hydraulic Color Ramp Legend */}
        <div className="absolute bottom-3 left-3 px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-white/92 dark:bg-[#11161E]/92 backdrop-blur-sm text-xs">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <span className="font-medium text-slate-800 dark:text-slate-200">{metricMeta.label}</span>
            <span className="font-mono text-slate-500 dark:text-slate-400">{metricMeta.unit}</span>
          </div>
          <div className="grid grid-cols-4 gap-0.5 w-44 h-2 rounded-sm overflow-hidden">
            <div className="bg-[#0EA5E9]" />
            <div className="bg-[#10B981]" />
            <div className="bg-[#F59E0B]" />
            <div className="bg-[#EF4444]" />
          </div>
          <div className="flex items-center justify-between mt-1 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
            <span>
              {(metricMeta.target === 'node' ? bounds.nodeMin : bounds.linkMin).toFixed(2)}
            </span>
            <span>
              {(
                ((metricMeta.target === 'node' ? bounds.nodeMin : bounds.linkMin) +
                  (metricMeta.target === 'node' ? bounds.nodeMax : bounds.linkMax)) /
                2
              ).toFixed(2)}
            </span>
            <span>
              {(metricMeta.target === 'node' ? bounds.nodeMax : bounds.linkMax).toFixed(2)}
            </span>
          </div>
        </div>

        {/* Bottom-Right Live CAD Coordinate Readout */}
        <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#11161E]/90 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
          X: {cursorCoords.x.toFixed(2)} · Y: {cursorCoords.y.toFixed(2)}
        </div>
      </div>

      {/* EPS Time Scrubber Bar */}
      <div className="flex items-center gap-4 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720]">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onTimestepChange(Math.max(0, timestepIdx - 1))}
            disabled={totalSteps <= 1}
            title="Bước trước"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={totalSteps <= 1}
            title={isPlaying ? 'Tạm dừng' : 'Phát mô phỏng EPS'}
            className="p-1.5 rounded bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 text-sky-600 dark:text-sky-400"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onTimestepChange(Math.min(Math.max(0, totalSteps - 1), timestepIdx + 1))}
            disabled={totalSteps <= 1}
            title="Bước tiếp"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, totalSteps - 1)}
          value={Math.min(timestepIdx, Math.max(0, totalSteps - 1))}
          onChange={(e) => onTimestepChange(Number(e.target.value))}
          disabled={totalSteps <= 1}
          aria-label="Thời điểm mô phỏng EPS"
          className="flex-1 accent-sky-500 cursor-pointer"
        />

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0 text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-sky-600 dark:text-sky-400">
            {currentStep ? formatSimTime(currentStep.time) : '00:00'}
          </span>
          <span className="text-slate-400 dark:text-slate-600">/</span>
          <span>
            {totalSteps > 0
              ? formatSimTime(simulation!.timesteps[totalSteps - 1].time)
              : '00:00'}
          </span>
          {simulation?.version && (
            <>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                OWA-EPANET {simulation.version}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interactive AutoCAD Command Line */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117] px-3 py-1.5">
        {commandLog.length > 0 && (
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mb-1">
            {commandLog[commandLog.length - 1]}
          </div>
        )}
        <form onSubmit={handleCommandSubmit} className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
            Command:
          </span>
          <input
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="Nhập lệnh AutoCAD: EPANET_RUN, EPANET_CONVERT, EPANET_ZOOM, EPANET_LABELS, EPANET_DXF, HELP..."
            className="flex-1 bg-transparent text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none"
          />
        </form>
      </div>
    </div>
  );
};
