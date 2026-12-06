import React from 'react';
import { Trash2 } from 'lucide-react';
import type {
  EpanetNetwork,
  NetworkLink,
  NetworkNode,
  SimulationOptions,
  SimulationResult,
  TimestepData,
} from '../../shared/epanetTypes';
import type { SelectionState } from './CadViewport';

interface PropertyInspectorProps {
  network: EpanetNetwork;
  selection: SelectionState | null;
  simulation: SimulationResult | null;
  currentStep: TimestepData | undefined;
  onUpdateNode: (id: string, patch: Partial<NetworkNode>) => void;
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onUpdateOptions: (patch: Partial<SimulationOptions>) => void;
  onDeleteItem: (kind: 'node' | 'link', id: string) => void;
}

const inputCls =
  'w-full px-2.5 py-1.5 rounded text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500';

export const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  network,
  selection,
  simulation,
  currentStep,
  onUpdateNode,
  onUpdateLink,
  onUpdateOptions,
  onDeleteItem,
}) => {
  const selectedNode =
    selection?.kind === 'node' ? network.nodes.find((n) => n.id === selection.id) : undefined;
  const selectedLink =
    selection?.kind === 'link' ? network.links.find((l) => l.id === selection.id) : undefined;

  const nodeRes = selectedNode ? currentStep?.nodes[selectedNode.id] : undefined;
  const linkRes = selectedLink ? currentStep?.links[selectedLink.id] : undefined;

  if (selectedNode) {
    const pressureStatus =
      nodeRes && selectedNode.kind === 'JUNCTION'
        ? nodeRes.pressure < 0
          ? { text: 'Cảnh báo: Áp lực âm', tone: 'text-rose-600 dark:text-rose-400' }
          : nodeRes.pressure < (simulation?.isMetric ? 15 : 20)
            ? { text: 'Áp lực thấp', tone: 'text-amber-600 dark:text-amber-400' }
            : { text: 'Áp lực đạt chuẩn', tone: 'text-emerald-600 dark:text-emerald-400' }
        : null;

    return (
      <aside className="w-[300px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720] flex flex-col overflow-y-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedNode.kind === 'RESERVOIR'
                ? 'Hồ chứa (Reservoir)'
                : selectedNode.kind === 'TANK'
                  ? 'Bể chứa (Tank)'
                  : 'Nút mạng (Junction)'}
            </h2>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
              ID: {selectedNode.id}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteItem('node', selectedNode.id)}
            title="Xóa đối tượng"
            className="p-1.5 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Live Hydraulic Telemetry */}
        {nodeRes && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Kết quả thủy lực hiện tại
              </span>
              {pressureStatus && (
                <span className={`text-xs font-medium ${pressureStatus.tone}`}>
                  {pressureStatus.text}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Áp lực</div>
                <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {nodeRes.pressure.toFixed(2)}
                  <span className="text-[11px] font-normal text-slate-500 ml-1">
                    {simulation?.pressureUnits || 'm'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Cột áp (Head)</div>
                <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {nodeRes.head.toFixed(2)}
                  <span className="text-[11px] font-normal text-slate-500 ml-1">
                    {simulation?.headUnits || 'm'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Lưu lượng nút</div>
                <div className="text-sm font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {nodeRes.demand.toFixed(2)} {simulation?.flowUnits || 'LPS'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {simulation?.chemName || 'Chất lượng'}
                </div>
                <div className="text-sm font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {nodeRes.quality.toFixed(3)} {simulation?.chemUnits || 'mg/L'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Editable CAD & Hydraulic Properties */}
        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-slate-500 dark:text-slate-400 block">Tọa độ X</span>
              <input
                type="number"
                step="0.5"
                value={selectedNode.x}
                onChange={(e) => onUpdateNode(selectedNode.id, { x: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 dark:text-slate-400 block">Tọa độ Y</span>
              <input
                type="number"
                step="0.5"
                value={selectedNode.y}
                onChange={(e) => onUpdateNode(selectedNode.id, { y: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
          </div>

          {selectedNode.kind === 'RESERVOIR' ? (
            <label className="space-y-1 block">
              <span className="text-slate-500 dark:text-slate-400 block">
                Tổng cột áp (Total Head, {simulation?.headUnits || 'm'})
              </span>
              <input
                type="number"
                step="1"
                value={selectedNode.head}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    head: Number(e.target.value),
                    elevation: Number(e.target.value),
                  })
                }
                className={inputCls}
              />
            </label>
          ) : (
            <label className="space-y-1 block">
              <span className="text-slate-500 dark:text-slate-400 block">
                Cao độ mặt đất (Elevation, {simulation?.headUnits || 'm'})
              </span>
              <input
                type="number"
                step="0.5"
                value={selectedNode.elevation}
                onChange={(e) => onUpdateNode(selectedNode.id, { elevation: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
          )}

          {selectedNode.kind === 'JUNCTION' && (
            <label className="space-y-1 block">
              <span className="text-slate-500 dark:text-slate-400 block">
                Lưu lượng cơ bản (Base Demand, {network.options.units})
              </span>
              <input
                type="number"
                step="1"
                value={selectedNode.baseDemand}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { baseDemand: Number(e.target.value) })
                }
                className={inputCls}
              />
            </label>
          )}

          {selectedNode.kind === 'TANK' && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">Mực ban đầu</span>
                <input
                  type="number"
                  value={selectedNode.initLevel}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { initLevel: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">Đường kính bể</span>
                <input
                  type="number"
                  value={selectedNode.diameter}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { diameter: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">Mực tối thiểu</span>
                <input
                  type="number"
                  value={selectedNode.minLevel}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { minLevel: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">Mực tối đa</span>
                <input
                  type="number"
                  value={selectedNode.maxLevel}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { maxLevel: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </label>
            </div>
          )}

          <label className="space-y-1 block">
            <span className="text-slate-500 dark:text-slate-400 block">
              Nồng độ ban đầu (Init Quality)
            </span>
            <input
              type="number"
              step="0.05"
              value={selectedNode.initQuality}
              onChange={(e) =>
                onUpdateNode(selectedNode.id, { initQuality: Number(e.target.value) })
              }
              className={inputCls}
            />
          </label>
        </div>
      </aside>
    );
  }

  if (selectedLink) {
    const velWarn =
      linkRes && Math.abs(linkRes.velocity) > (simulation?.isMetric ? 2.5 : 8.0)
        ? { text: 'Vận tốc cao', tone: 'text-amber-600 dark:text-amber-400' }
        : linkRes && linkRes.status === 0
          ? { text: 'Đang đóng', tone: 'text-slate-500 dark:text-slate-400' }
          : linkRes
            ? { text: 'Hoạt động ổn định', tone: 'text-emerald-600 dark:text-emerald-400' }
            : null;

    return (
      <aside className="w-[300px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720] flex flex-col overflow-y-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedLink.kind === 'PUMP'
                ? 'Trạm bơm (Pump)'
                : selectedLink.kind === 'VALVE'
                  ? 'Van điều tiết (Valve)'
                  : 'Đoạn ống (Pipe)'}
            </h2>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedLink.id} · {selectedLink.fromNode} → {selectedLink.toNode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteItem('link', selectedLink.id)}
            title="Xóa đoạn nối"
            className="p-1.5 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {linkRes && (
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Kết quả dòng chảy
              </span>
              {velWarn && <span className={`text-xs font-medium ${velWarn.tone}`}>{velWarn.text}</span>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Lưu lượng</div>
                <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {linkRes.flow.toFixed(2)}
                  <span className="text-[11px] font-normal text-slate-500 ml-1">
                    {simulation?.flowUnits || 'LPS'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Vận tốc</div>
                <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {linkRes.velocity.toFixed(2)}
                  <span className="text-[11px] font-normal text-slate-500 ml-1">
                    {simulation?.velocityUnits || 'm/s'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tổn thất</div>
                <div className="text-sm font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {linkRes.headloss.toFixed(3)} {simulation?.headlossUnits || 'm/km'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Trạng thái</div>
                <div className="text-sm font-mono text-slate-800 dark:text-slate-200">
                  {linkRes.status === 0 ? 'CLOSED' : 'OPEN'}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 space-y-3 text-xs">
          {selectedLink.kind === 'PIPE' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Chiều dài</span>
                  <input
                    type="number"
                    min="0.1"
                    value={selectedLink.length}
                    onChange={(e) =>
                      onUpdateLink(selectedLink.id, { length: Math.max(0.1, Number(e.target.value)) })
                    }
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Đường kính</span>
                  <input
                    type="number"
                    min="1"
                    value={selectedLink.diameter}
                    onChange={(e) =>
                      onUpdateLink(selectedLink.id, { diameter: Math.max(1, Number(e.target.value)) })
                    }
                    className={inputCls}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Độ nhám (C)</span>
                  <input
                    type="number"
                    step="1"
                    value={selectedLink.roughness}
                    onChange={(e) =>
                      onUpdateLink(selectedLink.id, { roughness: Number(e.target.value) })
                    }
                    className={inputCls}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Tổn thất cục bộ</span>
                  <input
                    type="number"
                    step="0.1"
                    value={selectedLink.minorLoss}
                    onChange={(e) =>
                      onUpdateLink(selectedLink.id, { minorLoss: Number(e.target.value) })
                    }
                    className={inputCls}
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="text-slate-500 dark:text-slate-400 block">Trạng thái ban đầu</span>
                <select
                  value={selectedLink.status}
                  onChange={(e) => onUpdateLink(selectedLink.id, { status: e.target.value })}
                  className={inputCls}
                >
                  <option value="Open">Open (Mở)</option>
                  <option value="Closed">Closed (Đóng)</option>
                  <option value="CV">CV (Van một chiều)</option>
                </select>
              </label>
            </>
          )}

          {selectedLink.kind === 'PUMP' && (
            <label className="space-y-1 block">
              <span className="text-slate-500 dark:text-slate-400 block">
                Tham số bơm (vd: HEAD 1 hoặc POWER 20)
              </span>
              <input
                type="text"
                value={selectedLink.pumpParams}
                onChange={(e) => onUpdateLink(selectedLink.id, { pumpParams: e.target.value })}
                className={inputCls}
              />
            </label>
          )}

          {selectedLink.kind === 'VALVE' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Loại van</span>
                  <select
                    value={selectedLink.valveType}
                    onChange={(e) => onUpdateLink(selectedLink.id, { valveType: e.target.value })}
                    className={inputCls}
                  >
                    <option value="PRV">PRV (Giảm áp)</option>
                    <option value="PSV">PSV (Duy trì áp)</option>
                    <option value="FCV">FCV (Khống chế lưu lượng)</option>
                    <option value="TCV">TCV (Tiết lưu)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400 block">Giá trị đặt</span>
                  <input
                    type="number"
                    value={selectedLink.setting}
                    onChange={(e) =>
                      onUpdateLink(selectedLink.id, { setting: Number(e.target.value) })
                    }
                    className={inputCls}
                  />
                </label>
              </div>
              <label className="space-y-1 block">
                <span className="text-slate-500 dark:text-slate-400 block">Đường kính van</span>
                <input
                  type="number"
                  value={selectedLink.diameter}
                  onChange={(e) =>
                    onUpdateLink(selectedLink.id, { diameter: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </label>
            </>
          )}
        </div>
      </aside>
    );
  }

  // Default: Network Summary & Hydraulic Options Inspector
  return (
    <aside className="w-[300px] shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720] flex flex-col overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Thuộc tính &amp; Tùy chọn thủy lực
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Chọn nút hoặc đoạn ống trên bản vẽ để chỉnh sửa chi tiết
        </p>
      </div>

      {/* Network Topology Summary */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-center">
        <div className="py-2 rounded bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
          <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {network.nodes.filter((n) => n.kind === 'JUNCTION').length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Nút</div>
        </div>
        <div className="py-2 rounded bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
          <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {network.links.filter((l) => l.kind === 'PIPE').length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Đoạn ống</div>
        </div>
        <div className="py-2 rounded bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
          <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {network.nodes.filter((n) => n.kind !== 'JUNCTION').length +
              network.links.filter((l) => l.kind !== 'PIPE').length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Nguồn / Bơm</div>
        </div>
      </div>

      {/* Hydraulic Options */}
      <div className="p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">Đơn vị lưu lượng</span>
            <select
              value={network.options.units}
              onChange={(e) => onUpdateOptions({ units: e.target.value })}
              className={inputCls}
            >
              <option value="LPS">LPS (Lít/giây)</option>
              <option value="LPM">LPM (Lít/phút)</option>
              <option value="CMH">CMH (m³/giờ)</option>
              <option value="CMD">CMD (m³/ngày)</option>
              <option value="GPM">GPM (US gal/min)</option>
              <option value="CFS">CFS (ft³/s)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">Công thức tổn thất</span>
            <select
              value={network.options.headloss}
              onChange={(e) => onUpdateOptions({ headloss: e.target.value })}
              className={inputCls}
            >
              <option value="H-W">Hazen-Williams</option>
              <option value="D-W">Darcy-Weisbach</option>
              <option value="C-M">Chezy-Manning</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">Thời gian EPS</span>
            <input
              type="text"
              value={network.options.duration}
              onChange={(e) => onUpdateOptions({ duration: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">Bước thời gian</span>
            <input
              type="text"
              value={network.options.hydraulicTimestep}
              onChange={(e) => onUpdateOptions({ hydraulicTimestep: e.target.value })}
              className={inputCls}
            />
          </label>
        </div>

        <label className="space-y-1 block">
          <span className="text-slate-500 dark:text-slate-400 block">
            Hệ số nhân lưu lượng (Demand Multiplier)
          </span>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={network.options.demandMultiplier}
            onChange={(e) =>
              onUpdateOptions({ demandMultiplier: Math.max(0.05, Number(e.target.value)) })
            }
            className={inputCls}
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-slate-500 dark:text-slate-400 block">Phân tích chất lượng nước</span>
          <select
            value={network.options.quality}
            onChange={(e) => onUpdateOptions({ quality: e.target.value })}
            className={inputCls}
          >
            <option value="Chlorine mg/L">Clo dư (Chlorine mg/L)</option>
            <option value="Age">Tuổi nước (Water Age)</option>
            <option value="None">Tắt phân tích chất lượng</option>
          </select>
        </label>

        {simulation?.stats && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-medium text-slate-700 dark:text-slate-300">
              Hội tụ giải thuật EPANET
            </div>
            <div className="flex justify-between font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              <span>Số vòng lặp</span>
              <span className="text-slate-800 dark:text-slate-200">
                {simulation.stats.iterations}
              </span>
            </div>
            <div className="flex justify-between font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              <span>Sai số tương đối</span>
              <span className="text-slate-800 dark:text-slate-200">
                {simulation.stats.relativeError.toFixed(6)}
              </span>
            </div>
            <div className="flex justify-between font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              <span>Sai số cột áp max</span>
              <span className="text-slate-800 dark:text-slate-200">
                {simulation.stats.maxHeadError.toFixed(5)}
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
