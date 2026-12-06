import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EpanetNetwork, SimulationResult } from '../../shared/epanetTypes';
import { findShortestNodePath, formatSimTime } from '../utils/hydraulicColors';

interface ChartsProfileViewProps {
  network: EpanetNetwork;
  simulation: SimulationResult | null;
  timestepIdx: number;
}

export const ChartsProfileView: React.FC<ChartsProfileViewProps> = ({
  network,
  simulation,
  timestepIdx,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(network.nodes[0]?.id || '');
  const [selectedLinkId, setSelectedLinkId] = useState<string>(network.links[0]?.id || '');
  const [profileStartId, setProfileStartId] = useState<string>(
    network.nodes.find((n) => n.kind === 'RESERVOIR')?.id || network.nodes[0]?.id || ''
  );
  const [profileEndId, setProfileEndId] = useState<string>(
    network.nodes[network.nodes.length - 1]?.id || ''
  );

  useEffect(() => {
    if (!network.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(network.nodes[0]?.id || '');
    }
    if (!network.links.some((l) => l.id === selectedLinkId)) {
      setSelectedLinkId(network.links[0]?.id || '');
    }
    if (!network.nodes.some((n) => n.id === profileStartId)) {
      setProfileStartId(
        network.nodes.find((n) => n.kind === 'RESERVOIR')?.id || network.nodes[0]?.id || ''
      );
    }
    if (!network.nodes.some((n) => n.id === profileEndId)) {
      setProfileEndId(network.nodes[network.nodes.length - 1]?.id || '');
    }
  }, [network, selectedNodeId, selectedLinkId, profileStartId, profileEndId]);

  const nodeSeries = useMemo(() => {
    if (!simulation || !selectedNodeId) return [];
    return simulation.timesteps.map((ts) => {
      const n = ts.nodes[selectedNodeId];
      return {
        time: formatSimTime(ts.time),
        pressure: n ? Number(n.pressure.toFixed(2)) : 0,
        head: n ? Number(n.head.toFixed(2)) : 0,
        quality: n ? Number(n.quality.toFixed(3)) : 0,
        demand: n ? Number(n.demand.toFixed(2)) : 0,
      };
    });
  }, [simulation, selectedNodeId]);

  const linkSeries = useMemo(() => {
    if (!simulation || !selectedLinkId) return [];
    return simulation.timesteps.map((ts) => {
      const l = ts.links[selectedLinkId];
      return {
        time: formatSimTime(ts.time),
        flow: l ? Number(Math.abs(l.flow).toFixed(2)) : 0,
        velocity: l ? Number(l.velocity.toFixed(2)) : 0,
        headloss: l ? Number(l.headloss.toFixed(3)) : 0,
      };
    });
  }, [simulation, selectedLinkId]);

  const hglProfileData = useMemo(() => {
    if (!simulation || !simulation.timesteps[timestepIdx]) return [];
    const step = simulation.timesteps[timestepIdx];
    const path = findShortestNodePath(network, profileStartId, profileEndId);
    let dist = 0;
    return path.map((node, i) => {
      if (i > 0) {
        const dx = node.x - path[i - 1].x;
        const dy = node.y - path[i - 1].y;
        dist += Math.hypot(dx, dy);
      }
      const r = step.nodes[node.id];
      return {
        nodeId: node.id,
        distance: Number(dist.toFixed(1)),
        elevation: Number(node.elevation.toFixed(2)),
        head: r ? Number(r.head.toFixed(2)) : Number(node.elevation.toFixed(2)),
        pressure: r ? Number(r.pressure.toFixed(2)) : 0,
      };
    });
  }, [network, simulation, timestepIdx, profileStartId, profileEndId]);

  const patternChartData = useMemo(() => {
    const pat = network.patterns[0];
    if (!pat) return [];
    return pat.multipliers.map((mult, idx) => ({
      period: `Kỳ ${idx + 1}`,
      multiplier: mult,
    }));
  }, [network.patterns]);

  if (!simulation || simulation.timesteps.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-slate-50 dark:bg-[#0D1117]">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Chưa có dữ liệu chuỗi thời gian
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Chạy mô phỏng thủy lực để vẽ biểu đồ biến thiên áp lực, lưu lượng và trắc dọc đường cột áp (HGL).
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#0D1117] p-6 space-y-6">
      {/* Row 1: HGL Longitudinal Profile */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Trắc dọc đường cột áp thủy lực (HGL) &amp; Cốt địa hình
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tự động tìm tuyến ống ngắn nhất giữa 2 nút tại thời điểm{' '}
              <span className="font-mono text-sky-600 dark:text-sky-400">
                {formatSimTime(simulation.timesteps[timestepIdx]?.time ?? 0)}
              </span>
              {' · '}Tương ứng lệnh AutoCAD <span className="font-mono">EPANET_PROFILE</span>
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Từ nút:</span>
            <select
              value={profileStartId}
              onChange={(e) => setProfileStartId(e.target.value)}
              className="px-2.5 py-1.5 rounded font-mono bg-slate-50 dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {network.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} ({n.kind})
                </option>
              ))}
            </select>
            <span className="text-slate-500 dark:text-slate-400">Đến nút:</span>
            <select
              value={profileEndId}
              onChange={(e) => setProfileEndId(e.target.value)}
              className="px-2.5 py-1.5 rounded font-mono bg-slate-50 dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {network.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} ({n.kind})
                </option>
              ))}
            </select>
          </div>
        </div>

        {hglProfileData.length < 2 ? (
          <div className="h-64 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
            Không tìm thấy đường ống liên thông giữa hai nút đã chọn.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hglProfileData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} />
                <XAxis dataKey="nodeId" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  domain={['auto', 'auto']}
                  unit={` ${simulation.headUnits || 'm'}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11161E',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="head"
                  name={`Đường cột áp HGL (${simulation.headUnits})`}
                  stroke="#0EA5E9"
                  fill="#0EA5E9"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="elevation"
                  name={`Cao độ mặt đất (${simulation.headUnits})`}
                  stroke="#94A3B8"
                  fill="#64748B"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Row 2: Node & Link EPS Time Series */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Biến thiên áp lực &amp; chất lượng nút theo giờ (EPS)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Áp lực ({simulation.pressureUnits}) · {simulation.chemName || 'Chất lượng'} (
                {simulation.chemUnits || 'mg/L'})
              </p>
            </div>
            <select
              value={selectedNodeId}
              onChange={(e) => setSelectedNodeId(e.target.value)}
              className="px-2.5 py-1.5 rounded text-xs font-mono bg-slate-50 dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {network.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  Nút {n.id}
                </option>
              ))}
            </select>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={nodeSeries} margin={{ top: 5, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11161E',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="pressure"
                  name={`Áp lực (${simulation.pressureUnits})`}
                  stroke="#0EA5E9"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="quality"
                  name={`${simulation.chemName || 'Chất lượng'} (${simulation.chemUnits || 'mg/L'})`}
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Biến thiên lưu lượng &amp; vận tốc đường ống (EPS)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lưu lượng ({simulation.flowUnits}) · Vận tốc ({simulation.velocityUnits})
              </p>
            </div>
            <select
              value={selectedLinkId}
              onChange={(e) => setSelectedLinkId(e.target.value)}
              className="px-2.5 py-1.5 rounded text-xs font-mono bg-slate-50 dark:bg-[#161D28] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {network.links.map((l) => (
                <option key={l.id} value={l.id}>
                  Tuyến {l.id} ({l.kind})
                </option>
              ))}
            </select>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={linkSeries} margin={{ top: 5, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11161E',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="flow"
                  name={`Lưu lượng (${simulation.flowUnits})`}
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="velocity"
                  name={`Vận tốc (${simulation.velocityUnits})`}
                  stroke="#A855F7"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 3: Demand Pattern */}
      {patternChartData.length > 0 && (
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Biểu đồ hệ số dùng nước (Demand Pattern #{network.patterns[0].id})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hệ số điều hòa theo chu kỳ trích xuất trực tiếp từ mục [PATTERNS] của mô hình EPANET
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={patternChartData} margin={{ top: 5, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11161E',
                    borderColor: '#334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="multiplier" name="Hệ số dùng nước" fill="#0EA5E9" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};
