import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import type { EpanetNetwork, SimulationResult, TimestepData } from '../../shared/epanetTypes';
import { formatSimTime, triggerTextDownload } from '../utils/hydraulicColors';

interface ResultsTableViewProps {
  network: EpanetNetwork;
  simulation: SimulationResult | null;
  timestepIdx: number;
  onTimestepChange: (idx: number) => void;
  onJumpToEntity: (kind: 'node' | 'link', id: string) => void;
}

type TableTab = 'nodes' | 'links';
type SortDir = 'asc' | 'desc';

export const ResultsTableView: React.FC<ResultsTableViewProps> = ({
  network,
  simulation,
  timestepIdx,
  onTimestepChange,
  onJumpToEntity,
}) => {
  const [tab, setTab] = useState<TableTab>('nodes');
  const [query, setQuery] = useState('');
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [sortCol, setSortCol] = useState<string>('id');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const step: TimestepData | undefined = simulation?.timesteps?.[timestepIdx];
  const lowPressThresh = simulation?.isMetric ? 15 : 20;
  const highVelThresh = simulation?.isMetric ? 2.5 : 8.0;

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const nodeRows = useMemo(() => {
    if (!step) return [];
    const list = network.nodes.map((n) => {
      const r = step.nodes[n.id];
      const pressure = r?.pressure ?? 0;
      const isWarn = n.kind === 'JUNCTION' && (pressure < 0 || pressure < lowPressThresh);
      const statusText =
        n.kind !== 'JUNCTION'
          ? 'Nguồn cấp'
          : pressure < 0
            ? 'Áp lực âm'
            : pressure < lowPressThresh
              ? 'Áp lực thấp'
              : 'Đạt chuẩn';
      return {
        id: n.id,
        kind: n.kind,
        elevation: n.elevation,
        demand: r?.demand ?? 0,
        head: r?.head ?? 0,
        pressure,
        quality: r?.quality ?? 0,
        isWarn,
        statusText,
      };
    });

    const filtered = list.filter((row) => {
      if (onlyWarnings && !row.isWarn) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return row.id.toLowerCase().includes(q) || row.kind.toLowerCase().includes(q);
      }
      return true;
    });

    filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortCol === 'id') return a.id.localeCompare(b.id, undefined, { numeric: true }) * mul;
      const va = (a as Record<string, unknown>)[sortCol];
      const vb = (b as Record<string, unknown>)[sortCol];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mul;
      return String(va).localeCompare(String(vb)) * mul;
    });
    return filtered;
  }, [network.nodes, step, query, onlyWarnings, sortCol, sortDir, lowPressThresh]);

  const linkRows = useMemo(() => {
    if (!step) return [];
    const list = network.links.map((l) => {
      const r = step.links[l.id];
      const vel = Math.abs(r?.velocity ?? 0);
      const isClosed = r?.status === 0;
      const isWarn = vel > highVelThresh || isClosed;
      const statusText = isClosed ? 'Đóng' : vel > highVelThresh ? 'Vận tốc cao' : 'Mở / Ổn định';
      return {
        id: l.id,
        kind: l.kind,
        fromTo: `${l.fromNode} → ${l.toNode}`,
        length: l.length,
        diameter: l.diameter,
        flow: r?.flow ?? 0,
        velocity: vel,
        headloss: r?.headloss ?? 0,
        quality: r?.quality ?? 0,
        isWarn,
        statusText,
      };
    });

    const filtered = list.filter((row) => {
      if (onlyWarnings && !row.isWarn) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          row.id.toLowerCase().includes(q) ||
          row.fromTo.toLowerCase().includes(q) ||
          row.kind.toLowerCase().includes(q)
        );
      }
      return true;
    });

    filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortCol === 'id') return a.id.localeCompare(b.id, undefined, { numeric: true }) * mul;
      const va = (a as Record<string, unknown>)[sortCol];
      const vb = (b as Record<string, unknown>)[sortCol];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mul;
      return String(va).localeCompare(String(vb)) * mul;
    });
    return filtered;
  }, [network.links, step, query, onlyWarnings, sortCol, sortDir, highVelThresh]);

  const handleExportCsv = () => {
    if (!step) return;
    const lines: string[] = [];
    if (tab === 'nodes') {
      lines.push(
        `ID,Loai,CaoDo(${simulation?.headUnits}),LuuLuong(${simulation?.flowUnits}),CotAp(${simulation?.headUnits}),ApLuc(${simulation?.pressureUnits}),ChatLuong(${simulation?.chemUnits || 'mg/L'}),TrangThai`
      );
      nodeRows.forEach((r) =>
        lines.push(
          `${r.id},${r.kind},${r.elevation.toFixed(2)},${r.demand.toFixed(3)},${r.head.toFixed(3)},${r.pressure.toFixed(3)},${r.quality.toFixed(3)},${r.statusText}`
        )
      );
      triggerTextDownload(`epanet_nodes_${formatSimTime(step.time).replace(':', 'h')}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    } else {
      lines.push(
        `ID,Loai,Tuyen,ChieuDai,DuongKinh,LuuLuong(${simulation?.flowUnits}),VanToc(${simulation?.velocityUnits}),TonThat(${simulation?.headlossUnits}),ChatLuong,TrangThai`
      );
      linkRows.forEach((r) =>
        lines.push(
          `${r.id},${r.kind},"${r.fromTo}",${r.length.toFixed(1)},${r.diameter.toFixed(1)},${r.flow.toFixed(3)},${r.velocity.toFixed(3)},${r.headloss.toFixed(3)},${r.quality.toFixed(3)},${r.statusText}`
        )
      );
      triggerTextDownload(`epanet_links_${formatSimTime(step.time).replace(':', 'h')}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    }
  };

  if (!simulation || !step) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-slate-50 dark:bg-[#0D1117]">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Chưa có kết quả tính toán thủy lực
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
          Nhấn nút Chạy thủy lực ở góc trên bên phải để lõi OWA-EPANET 2.3 tính toán áp lực, cột áp, lưu lượng và chất lượng nước cho toàn mạng.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-[#0D1117] p-5 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center p-1 rounded-lg bg-slate-200/80 dark:bg-[#151C27] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTab('nodes');
                setSortCol('id');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'nodes'
                  ? 'bg-white dark:bg-[#1F2937] text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Bảng Nút ({nodeRows.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('links');
                setSortCol('id');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'links'
                  ? 'bg-white dark:bg-[#1F2937] text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Bảng Đoạn Ống &amp; Bơm ({linkRows.length})
            </button>
          </div>

          <select
            value={timestepIdx}
            onChange={(e) => onTimestepChange(Number(e.target.value))}
            aria-label="Chọn thời điểm báo cáo"
            className="px-3 py-1.5 rounded-md text-xs font-mono tabular-nums bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
          >
            {simulation.timesteps.map((ts, i) => (
              <option key={ts.time} value={i}>
                Thời điểm {formatSimTime(ts.time)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo ID..."
              className="pl-8 pr-3 py-1.5 w-48 rounded-md text-xs bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyWarnings}
              onChange={(e) => setOnlyWarnings(e.target.checked)}
              className="accent-sky-500 rounded"
            />
            Chỉ hiện cảnh báo
          </label>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white dark:bg-[#151C27] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV Excel
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E]">
        {tab === 'nodes' ? (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#161D28] border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                {[
                  { key: 'id', label: 'ID Nút', align: 'left' },
                  { key: 'kind', label: 'Loại', align: 'left' },
                  { key: 'elevation', label: `Cao độ (${simulation.headUnits})`, align: 'right' },
                  { key: 'demand', label: `Lưu lượng (${simulation.flowUnits})`, align: 'right' },
                  { key: 'head', label: `Cột áp HGL (${simulation.headUnits})`, align: 'right' },
                  { key: 'pressure', label: `Áp lực (${simulation.pressureUnits})`, align: 'right' },
                  {
                    key: 'quality',
                    label: `${simulation.chemName || 'Chất lượng'} (${simulation.chemUnits || 'mg/L'})`,
                    align: 'right',
                  },
                  { key: 'statusText', label: 'Đánh giá', align: 'left' },
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`px-3.5 py-2.5 font-medium cursor-pointer select-none whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {nodeRows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onJumpToEntity('node', row.id)}
                  className="hover:bg-sky-500/8 cursor-pointer transition-colors"
                >
                  <td className="px-3.5 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {row.id}
                  </td>
                  <td className="px-3.5 py-2 text-slate-600 dark:text-slate-400">{row.kind}</td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row.elevation.toFixed(2)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row.demand.toFixed(2)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row.head.toFixed(2)}
                  </td>
                  <td
                    className={`px-3.5 py-2 text-right font-mono tabular-nums font-medium ${
                      row.pressure < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : row.isWarn
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.pressure.toFixed(2)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {row.quality.toFixed(3)}
                  </td>
                  <td
                    className={`px-3.5 py-2 font-medium ${
                      row.pressure < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : row.isWarn
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {row.statusText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#161D28] border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                {[
                  { key: 'id', label: 'ID Tuyến', align: 'left' },
                  { key: 'kind', label: 'Loại', align: 'left' },
                  { key: 'fromTo', label: 'Nút đầu → Nút cuối', align: 'left' },
                  { key: 'length', label: 'Chiều dài', align: 'right' },
                  { key: 'diameter', label: 'Đường kính', align: 'right' },
                  { key: 'flow', label: `Lưu lượng (${simulation.flowUnits})`, align: 'right' },
                  { key: 'velocity', label: `Vận tốc (${simulation.velocityUnits})`, align: 'right' },
                  { key: 'headloss', label: `Tổn thất (${simulation.headlossUnits})`, align: 'right' },
                  { key: 'statusText', label: 'Trạng thái', align: 'left' },
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`px-3.5 py-2.5 font-medium cursor-pointer select-none whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {linkRows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onJumpToEntity('link', row.id)}
                  className="hover:bg-sky-500/8 cursor-pointer transition-colors"
                >
                  <td className="px-3.5 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {row.id}
                  </td>
                  <td className="px-3.5 py-2 text-slate-600 dark:text-slate-400">{row.kind}</td>
                  <td className="px-3.5 py-2 font-mono text-slate-700 dark:text-slate-300">
                    {row.fromTo}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row.length.toFixed(1)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row.diameter.toFixed(1)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                    {row.flow.toFixed(2)}
                  </td>
                  <td
                    className={`px-3.5 py-2 text-right font-mono tabular-nums font-medium ${
                      row.velocity > highVelThresh
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.velocity.toFixed(2)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {row.headloss.toFixed(3)}
                  </td>
                  <td
                    className={`px-3.5 py-2 font-medium ${
                      row.statusText === 'Đóng'
                        ? 'text-slate-500 dark:text-slate-400'
                        : row.isWarn
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {row.statusText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
