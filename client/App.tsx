import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Circle,
  Cylinder,
  Database,
  Download,
  Eye,
  FileUp,
  GitBranch,
  Gauge,
  Moon,
  MousePointer2,
  Navigation,
  Play,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  EpanetNetwork,
  NetworkLink,
  NetworkNode,
  SimulationOptions,
  SimulationResult,
  ThematicMetric,
} from '../shared/epanetTypes';
import { exportNetworkToDxf, parseInp, serializeInp } from '../shared/inpCodec';
import { CadViewport, type CadTool, type SelectionState } from './components/CadViewport';
import { PropertyInspector } from './components/PropertyInspector';
import { ResultsTableView } from './components/ResultsTableView';
import { ChartsProfileView } from './components/ChartsProfileView';
import { AutoCadPluginView } from './components/AutoCadPluginView';
import { triggerTextDownload } from './utils/hydraulicColors';

type WorkspaceTab = 'cad' | 'tables' | 'charts' | 'plugin';

interface ExampleItem {
  name: string;
  description: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('cad');
  const [darkMode, setDarkMode] = useState(true);
  const [examples, setExamples] = useState<ExampleItem[]>([]);
  const [selectedExample, setSelectedExample] = useState('Net1.inp');

  const [network, setNetwork] = useState<EpanetNetwork>(() =>
    parseInp('[TITLE]\nĐang tải mạng EPANET...\n[END]')
  );
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const [timestepIdx, setTimestepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTool, setActiveTool] = useState<CadTool>('select');
  const [metric, setMetric] = useState<ThematicMetric>('pressure');
  const [showLabels, setShowLabels] = useState(true);
  const [showFlowArrows, setShowFlowArrows] = useState(true);
  const [selection, setSelection] = useState<SelectionState | null>(null);

  const [explorerFilter, setExplorerFilter] = useState('');
  const [explorerCategory, setExplorerCategory] = useState<'nodes' | 'links'>('nodes');
  const [commandLog, setCommandLog] = useState<string[]>([
    '[EpanetCAD 2.3] Sẵn sàng. Gõ lệnh EPANET_RUN, EPANET_CONVERT, EPANET_DXF hoặc HELP.',
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const appendLog = useCallback((line: string) => {
    setCommandLog((prev) => [...prev.slice(-20), line]);
  }, []);

  const runSimulationForNetwork = useCallback(
    async (net: EpanetNetwork) => {
      setIsSimulating(true);
      setSimError(null);
      try {
        const inpText = serializeInp(net);
        const res = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ inp: inpText }),
        });
        const data: SimulationResult = await res.json();
        if (!data.ok) {
          setSimError(data.error || 'Lỗi tính toán thủy lực EPANET.');
          appendLog(`[EPANET Lỗi ${data.errorCode ?? ''}] ${data.error || 'Không thể hội tụ.'}`);
        } else {
          setSimulation(data);
          setTimestepIdx(0);
          setIsPlaying(false);
          appendLog(
            `[EPANET ${data.version}] Giải thành công ${data.timesteps.length} bước thời gian (${data.flowUnits}) · ${data.stats?.iterations ?? 0} vòng lặp.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ tính toán.';
        setSimError(msg);
        appendLog(`[Lỗi kết nối] ${msg}`);
      } finally {
        setIsSimulating(false);
      }
    },
    [appendLog]
  );

  const loadExampleNetwork = useCallback(
    async (name: string) => {
      try {
        const res = await fetch(`/api/examples/${encodeURIComponent(name)}`);
        const data = await res.json();
        if (data.content) {
          const parsed = parseInp(data.content);
          setNetwork(parsed);
          setSelectedExample(name);
          setSelection(null);
          appendLog(`[EpanetCAD] Đã mở mạng mẫu ${name} (${parsed.nodes.length} nút, ${parsed.links.length} tuyến).`);
          await runSimulationForNetwork(parsed);
        }
      } catch {
        setSimError('Không thể tải tệp mạng mẫu từ kho OWA-EPANET.');
      }
    },
    [appendLog, runSimulationForNetwork]
  );

  // Initial load of examples + Net1.inp
  useEffect(() => {
    fetch('/api/examples')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.examples)) setExamples(d.examples);
      })
      .catch(() => {});
    loadExampleNetwork('Net1.inp');
  }, [loadExampleNetwork]);

  // EPS Playback timer
  useEffect(() => {
    if (!isPlaying || !simulation || simulation.timesteps.length <= 1) return;
    const timer = window.setInterval(() => {
      setTimestepIdx((prev) => (prev + 1) % simulation.timesteps.length);
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying, simulation]);

  // Network Editing Handlers
  const handleAddNode = useCallback(
    (kind: NetworkNode['kind'], x: number, y: number) => {
      const prefix = kind === 'RESERVOIR' ? 'R' : kind === 'TANK' ? 'T' : 'J';
      let idx = network.nodes.length + 1;
      while (network.nodes.some((n) => n.id === `${prefix}${idx}`)) idx++;
      const id = `${prefix}${idx}`;
      const avgElev =
        network.nodes.length > 0
          ? Math.round(network.nodes.reduce((s, n) => s + n.elevation, 0) / network.nodes.length)
          : 50;

      const newNode: NetworkNode = {
        id,
        kind,
        x,
        y,
        elevation: kind === 'RESERVOIR' ? avgElev + 40 : avgElev,
        baseDemand: kind === 'JUNCTION' ? 50 : 0,
        pattern: '',
        head: kind === 'RESERVOIR' ? avgElev + 40 : 0,
        initLevel: kind === 'TANK' ? 15 : 0,
        minLevel: 0,
        maxLevel: kind === 'TANK' ? 30 : 0,
        diameter: kind === 'TANK' ? 20 : 0,
        minVol: 0,
        volCurve: '',
        initQuality: 0.5,
      };
      setNetwork((prev) => ({ ...prev, nodes: [...prev.nodes, newNode] }));
      setSelection({ kind: 'node', id });
      appendLog(`[CAD] Đã thêm ${kind} ${id} tại (${x.toFixed(1)}, ${y.toFixed(1)}).`);
    },
    [network.nodes, appendLog]
  );

  const handleMoveNode = useCallback((id: string, x: number, y: number) => {
    setNetwork((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
    }));
  }, []);

  const handleAddLink = useCallback(
    (kind: NetworkLink['kind'], fromId: string, toId: string) => {
      const prefix = kind === 'PUMP' ? 'PU' : kind === 'VALVE' ? 'V' : 'P';
      let idx = network.links.length + 1;
      while (network.links.some((l) => l.id === `${prefix}${idx}`)) idx++;
      const id = `${prefix}${idx}`;
      const n1 = network.nodes.find((n) => n.id === fromId);
      const n2 = network.nodes.find((n) => n.id === toId);
      const geomDist = n1 && n2 ? Math.hypot(n2.x - n1.x, n2.y - n1.y) : 100;
      const computedLen = Math.max(10, Math.round(geomDist * 10));

      const newLink: NetworkLink = {
        id,
        kind,
        fromNode: fromId,
        toNode: toId,
        length: kind === 'PIPE' ? computedLen : 0,
        diameter: network.options.units === 'GPM' ? 10 : 150,
        roughness: 110,
        minorLoss: 0,
        status: 'Open',
        pumpParams: kind === 'PUMP' ? 'POWER 25' : '',
        valveType: kind === 'VALVE' ? 'PRV' : '',
        setting: kind === 'VALVE' ? 35 : 0,
        vertices: [],
      };
      setNetwork((prev) => ({ ...prev, links: [...prev.links, newLink] }));
      setSelection({ kind: 'link', id });
      appendLog(`[CAD] Đã nối ${kind} ${id}: ${fromId} → ${toId} (L=${computedLen}).`);
    },
    [network.links, network.nodes, network.options.units, appendLog]
  );

  const handleDeleteItem = useCallback(
    (kind: 'node' | 'link', id: string) => {
      if (kind === 'node') {
        setNetwork((prev) => ({
          ...prev,
          nodes: prev.nodes.filter((n) => n.id !== id),
          links: prev.links.filter((l) => l.fromNode !== id && l.toNode !== id),
        }));
      } else {
        setNetwork((prev) => ({
          ...prev,
          links: prev.links.filter((l) => l.id !== id),
        }));
      }
      setSelection(null);
      appendLog(`[CAD] Đã xóa ${kind === 'node' ? 'nút' : 'tuyến'} ${id}.`);
    },
    [appendLog]
  );

  const handleUpdateNode = useCallback((id: string, patch: Partial<NetworkNode>) => {
    setNetwork((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  }, []);

  const handleUpdateLink = useCallback((id: string, patch: Partial<NetworkLink>) => {
    setNetwork((prev) => ({
      ...prev,
      links: prev.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }, []);

  const handleUpdateOptions = useCallback((patch: Partial<SimulationOptions>) => {
    setNetwork((prev) => ({
      ...prev,
      options: { ...prev.options, ...patch },
    }));
  }, []);

  // Import local .INP file
  const handleImportInpFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const content = String(reader.result || '');
      const parsed = parseInp(content);
      setNetwork(parsed);
      setSelection(null);
      appendLog(`[Import .INP] Đã nạp ${file.name} (${parsed.nodes.length} nút, ${parsed.links.length} tuyến).`);
      await runSimulationForNetwork(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Export .INP & AutoCAD .DXF
  const handleExportInp = () => {
    const text = serializeInp(network);
    triggerTextDownload(`${selectedExample.replace(/\.inp$/i, '')}_edited.inp`, text);
    appendLog('[Export .INP] Đã xuất mô hình ra tệp chuẩn EPANET (.inp).');
  };

  const handleExportDxf = () => {
    const step = simulation?.timesteps?.[timestepIdx];
    const dxf = exportNetworkToDxf(network, step);
    triggerTextDownload(`${selectedExample.replace(/\.inp$/i, '')}_autocad.dxf`, dxf);
    appendLog('[Export .DXF] Đã xuất bản vẽ CAD có phân lớp EPANET_PIPES / EPANET_NODES / EPANET_LABELS (.dxf).');
  };

  // Demo CAD Polyline-to-EPANET Converter (generates a fresh metric urban loop network from CAD polylines)
  const handleConvertSampleCadPolylines = async () => {
    const sampleMetricInp = `[TITLE]
 Mạng cấp nước đô thị chuyển đổi từ Polyline AutoCAD (Hệ Mét - LPS)

[JUNCTIONS]
;ID              Elev        Demand      Pattern
 J1              12.0        8.5         1 ;
 J2              11.5        10.0        1 ;
 J3              10.0        12.5        1 ;
 J4              14.0        9.0         1 ;
 J5              13.0        11.0        1 ;
 J6              11.0        7.5         1 ;

[RESERVOIRS]
;ID              Head
 R1              52.0 ;

[TANKS]
;ID              Elevation   InitLevel   MinLevel    MaxLevel    Diameter    MinVol
 T1              36.0        10.0        2.0         16.0        14.0        0 ;

[PIPES]
;ID              Node1   Node2   Length  Diameter    Roughness   MinorLoss   Status
 P1              R1      J1      320     250         120         0           Open ;
 P2              J1      J2      280     200         120         0           Open ;
 P3              J2      J3      310     150         120         0           Open ;
 P4              J1      J4      260     200         120         0           Open ;
 P5              J4      J5      290     150         120         0           Open ;
 P6              J5      J6      300     150         120         0           Open ;
 P7              J2      J5      255     150         120         0           Open ;
 P8              J3      J6      260     125         120         0           Open ;
 P9              J4      T1      180     200         120         0           Open ;

[PATTERNS]
 1   0.7 0.8 1.0 1.3 1.4 1.2 1.0 0.9 1.1 1.3 1.1 0.8

[QUALITY]
 R1   0.9
 T1   0.8
 J1   0.5
 J2   0.5
 J3   0.5
 J4   0.5
 J5   0.5
 J6   0.5

[REACTIONS]
 Global Bulk  -0.4
 Global Wall  -0.6

[TIMES]
 Duration            24:00
 Hydraulic Timestep  1:00
 Quality Timestep    0:05
 Pattern Timestep    2:00
 Report Timestep     1:00

[OPTIONS]
 Units               LPS
 Headloss            H-W
 Pattern             1
 Quality             Chlorine mg/L

[COORDINATES]
 R1   10   80
 J1   45   80
 J2   85   80
 J3   125  80
 J4   45   40
 J5   85   40
 J6   125  40
 T1   15   20

[END]`;
    const parsed = parseInp(sampleMetricInp);
    setNetwork(parsed);
    setSelectedExample('CAD_UrbanLoop.inp');
    setSelection(null);
    setActiveTab('cad');
    appendLog('[EPANET_CONVERT] Đã chuyển đổi 9 tuyến LWPolyline AutoCAD (hệ mét LPS) thành mạng vòng hoàn chỉnh.');
    await runSimulationForNetwork(parsed);
  };

  // Interactive AutoCAD Command Line Executor
  const handleExecuteCommand = useCallback(
    (rawCmd: string): string => {
      const cmd = rawCmd.trim().toUpperCase();
      switch (cmd) {
        case 'EPANET_RUN':
        case 'RUN':
          runSimulationForNetwork(network);
          return 'Đang chạy lõi thủy lực OWA-EPANET 2.3...';
        case 'EPANET_CONVERT':
        case 'CONVERT':
          handleConvertSampleCadPolylines();
          return 'Đã thực thi chuyển đổi Polyline CAD.';
        case 'EPANET_PIPE':
        case 'EPANET_DRAW_PIPE':
          setActiveTool('pipe');
          appendLog('[Command] Đã bật công cụ vẽ Ống (Pipe): chọn nút đầu và nút cuối.');
          return 'Pipe tool active';
        case 'EPANET_NODE':
        case 'EPANET_DRAW_NODE':
          setActiveTool('junction');
          appendLog('[Command] Đã bật công cụ đặt Nút (Junction): nhấp lên bản vẽ CAD.');
          return 'Junction tool active';
        case 'EPANET_LABELS':
          setShowLabels((v) => !v);
          appendLog('[Command] Đã chuyển đổi hiển thị nhãn kết quả trên bản vẽ.');
          return 'Labels toggled';
        case 'EPANET_DXF':
          handleExportDxf();
          return 'Exported DXF';
        case 'EPANET_INP':
        case 'EPANET_EXPORT':
          handleExportInp();
          return 'Exported INP';
        case 'EPANET_PROFILE':
          setActiveTab('charts');
          appendLog('[Command] Đã mở biểu đồ Trắc dọc cột áp thủy lực (HGL).');
          return 'Opened HGL profile';
        case 'EPANET_ZOOM':
        case 'ZE':
          appendLog('[Command] Đã thu phóng vừa khung toàn bộ mạng lưới (Zoom Extents).');
          return 'Zoom Extents';
        case 'HELP':
          appendLog(
            '[HELP] Các lệnh hỗ trợ: EPANET_RUN, EPANET_CONVERT, EPANET_NODE, EPANET_PIPE, EPANET_LABELS, EPANET_PROFILE, EPANET_DXF, EPANET_EXPORT, ZE'
          );
          return 'Help printed';
        default:
          appendLog(`[Command] Không nhận diện lệnh "${rawCmd}". Gõ HELP để xem danh sách lệnh.`);
          return 'Unknown';
      }
    },
    [network, runSimulationForNetwork, appendLog]
  );

  const currentStep = simulation?.timesteps?.[timestepIdx];

  const filteredExplorerNodes = useMemo(() => {
    const q = explorerFilter.trim().toLowerCase();
    return network.nodes.filter(
      (n) => !q || n.id.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q)
    );
  }, [network.nodes, explorerFilter]);

  const filteredExplorerLinks = useMemo(() => {
    const q = explorerFilter.trim().toLowerCase();
    return network.links.filter(
      (l) =>
        !q ||
        l.id.toLowerCase().includes(q) ||
        l.fromNode.toLowerCase().includes(q) ||
        l.toNode.toLowerCase().includes(q)
    );
  }, [network.links, explorerFilter]);

  const drawingTools: Array<{ id: CadTool; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Chọn', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'junction', label: 'Nút', icon: <Circle className="w-3.5 h-3.5" /> },
    { id: 'reservoir', label: 'Hồ', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'tank', label: 'Bể', icon: <Cylinder className="w-3.5 h-3.5" /> },
    { id: 'pipe', label: 'Ống', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'pump', label: 'Bơm', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'valve', label: 'Van', icon: <Gauge className="w-3.5 h-3.5" /> },
    { id: 'delete', label: 'Xóa', icon: <Trash2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-[#0E1117] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="h-14 shrink-0 px-6 flex items-center justify-between gap-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E]">
        {/* Zone 1: Single wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('cad');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          EpanetCAD
        </a>

        {/* Zone 2: 4 Clean Single-Line Nav Tabs */}
        <nav className="flex items-center gap-6 h-full">
          {(
            [
              { id: 'cad', label: 'Bản vẽ CAD' },
              { id: 'tables', label: 'Bảng kết quả' },
              { id: 'charts', label: 'Biểu đồ & Trắc dọc' },
              { id: 'plugin', label: 'Plugin AutoCAD' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action Button */}
        <div className="shrink-0">
          <button
            type="button"
            disabled={isSimulating}
            onClick={() => runSimulationForNetwork(network)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {isSimulating ? 'Đang giải EPANET...' : 'Chạy thủy lực'}
          </button>
        </div>
      </header>

      {/* AutoCAD Ribbon Toolbar (Workspace Controls) */}
      {activeTab !== 'plugin' && (
        <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141A24] flex flex-wrap items-center justify-between gap-3">
          {/* Left Group: Network Preset, Import/Export INP & DXF */}
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedExample}
              onChange={(e) => loadExampleNetwork(e.target.value)}
              aria-label="Chọn mạng mẫu EPANET"
              className="px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              {examples.length > 0 ? (
                examples.map((ex) => (
                  <option key={ex.name} value={ex.name}>
                    {ex.name}
                  </option>
                ))
              ) : (
                <option value="Net1.inp">Net1.inp</option>
              )}
              {selectedExample === 'CAD_UrbanLoop.inp' && (
                <option value="CAD_UrbanLoop.inp">CAD_UrbanLoop.inp (Hệ Mét)</option>
              )}
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".inp,.INP"
              onChange={handleImportInpFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Mở .INP
            </button>

            <button
              type="button"
              onClick={handleConvertSampleCadPolylines}
              title="Mô phỏng chuyển đổi đối tượng Polyline CAD sang mạng vòng EPANET hệ mét"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-sky-500" />
              Chuyển Polyline CAD
            </button>

            <button
              type="button"
              onClick={handleExportInp}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất .INP
            </button>

            <button
              type="button"
              onClick={handleExportDxf}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              Xuất AutoCAD .DXF
            </button>
          </div>

          {/* Center Group: CAD Drawing Tools */}
          {activeTab === 'cad' && (
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-200/80 dark:bg-[#0E131B] border border-slate-200 dark:border-slate-800">
              {drawingTools.map((tool) => {
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tool.icon}
                    {tool.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Right Group: Thematic Overlay, Labels, Theme */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={metric}
                onChange={(e) => setMetric(e.target.value as ThematicMetric)}
                aria-label="Chọn bản đồ màu thủy lực"
                className="px-2.5 py-1.5 rounded text-xs font-medium bg-white dark:bg-[#1B2330] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
              >
                <option value="pressure">Màu: Áp lực (Pressure)</option>
                <option value="head">Màu: Cột áp (Head)</option>
                <option value="velocity">Màu: Vận tốc (Velocity)</option>
                <option value="flow">Màu: Lưu lượng (Flow)</option>
                <option value="headloss">Màu: Tổn thất (Headloss)</option>
                <option value="quality">Màu: Chất lượng (Chlorine)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              title="Bật/tắt nhãn kết quả CAD"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                showLabels
                  ? 'border-sky-500/50 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2330] text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Nhãn
            </button>

            <button
              type="button"
              onClick={() => setShowFlowArrows((v) => !v)}
              title="Bật/tắt mũi tên chiều dòng chảy"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                showFlowArrows
                  ? 'border-sky-500/50 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2330] text-slate-600 dark:text-slate-400'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              Hướng dòng
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối AutoCAD'}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2330] text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Error / Hydraulic Warning Banner */}
      {(simError || simulation?.warning) && (
        <div className="px-4 py-2 text-xs flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{simError || `Cảnh báo EPANET: ${simulation?.warning}`}</span>
          </div>
          <button
            type="button"
            onClick={() => setSimError(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Active Workspace Viewport */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {activeTab === 'cad' && (
          <>
            {/* Left Dockable Palette: Network Explorer (mirrors AutoCAD WPF PaletteSet) */}
            <aside className="w-[248px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720] flex flex-col min-h-0">
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center p-0.5 rounded bg-slate-100 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setExplorerCategory('nodes')}
                    className={`flex-1 py-1 text-xs font-medium rounded transition-colors ${
                      explorerCategory === 'nodes'
                        ? 'bg-white dark:bg-[#1C2432] text-slate-900 dark:text-slate-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Nút ({network.nodes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplorerCategory('links')}
                    className={`flex-1 py-1 text-xs font-medium rounded transition-colors ${
                      explorerCategory === 'links'
                        ? 'bg-white dark:bg-[#1C2432] text-slate-900 dark:text-slate-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Tuyến ({network.links.length})
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={explorerFilter}
                    onChange={(e) => setExplorerFilter(e.target.value)}
                    placeholder="Lọc đối tượng CAD..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded text-xs bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                {explorerCategory === 'nodes'
                  ? filteredExplorerNodes.map((n) => {
                      const active = selection?.kind === 'node' && selection.id === n.id;
                      const res = currentStep?.nodes[n.id];
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelection({ kind: 'node', id: n.id })}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                            active
                              ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-semibold truncate">{n.id}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {n.kind}
                            </div>
                          </div>
                          {res && (
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-slate-900 dark:text-slate-100">
                                {res.pressure.toFixed(1)} {simulation?.pressureUnits}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                H {res.head.toFixed(1)}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })
                  : filteredExplorerLinks.map((l) => {
                      const active = selection?.kind === 'link' && selection.id === l.id;
                      const res = currentStep?.links[l.id];
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => setSelection({ kind: 'link', id: l.id })}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                            active
                              ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-semibold truncate">{l.id}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {l.fromNode} → {l.toNode}
                            </div>
                          </div>
                          {res && (
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-slate-900 dark:text-slate-100">
                                {Math.abs(res.flow).toFixed(1)}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                v {res.velocity.toFixed(2)}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
              </div>
            </aside>

            {/* Center CAD Viewport */}
            <CadViewport
              network={network}
              simulation={simulation}
              timestepIdx={timestepIdx}
              onTimestepChange={setTimestepIdx}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              activeTool={activeTool}
              onToolChange={setActiveTool}
              metric={metric}
              showLabels={showLabels}
              showFlowArrows={showFlowArrows}
              selection={selection}
              onSelect={setSelection}
              onAddNode={handleAddNode}
              onMoveNode={handleMoveNode}
              onAddLink={handleAddLink}
              onDeleteItem={handleDeleteItem}
              onExecuteCommand={handleExecuteCommand}
              commandLog={commandLog}
            />

            {/* Right Dockable Property Inspector */}
            <PropertyInspector
              network={network}
              selection={selection}
              simulation={simulation}
              currentStep={currentStep}
              onUpdateNode={handleUpdateNode}
              onUpdateLink={handleUpdateLink}
              onUpdateOptions={handleUpdateOptions}
              onDeleteItem={handleDeleteItem}
            />
          </>
        )}

        {activeTab === 'tables' && (
          <ResultsTableView
            network={network}
            simulation={simulation}
            timestepIdx={timestepIdx}
            onTimestepChange={setTimestepIdx}
            onJumpToEntity={(kind, id) => {
              setSelection({ kind, id });
              setActiveTab('cad');
            }}
          />
        )}

        {activeTab === 'charts' && (
          <ChartsProfileView
            network={network}
            simulation={simulation}
            timestepIdx={timestepIdx}
          />
        )}

        {activeTab === 'plugin' && <AutoCadPluginView />}
      </main>
    </div>
  );
}
