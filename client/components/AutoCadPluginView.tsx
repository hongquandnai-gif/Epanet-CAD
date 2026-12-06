import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen, Terminal } from 'lucide-react';
import type { PluginSourceFile } from '../../shared/epanetTypes';

const AUTOCAD_COMMANDS = [
  {
    cmd: 'EPANET_UI',
    ribbon: 'Bảng EPANET',
    desc: 'Mở bảng điều khiển thủy lực dockable (WPF PaletteSet) đồng bộ giao diện tối AutoCAD',
  },
  {
    cmd: 'EPANET_CONVERT',
    ribbon: 'Chuyển Polyline',
    desc: 'Chọn các đường Line / LWPolyline CAD, tự động bắt điểm nút & tính chiều dài đoạn ống',
  },
  {
    cmd: 'EPANET_RUN',
    ribbon: 'Chạy Thủy Lực',
    desc: 'Gọi trực tiếp lõi OWA-EPANET 2.3 (epanet2.dll) giải thủy lực & chất lượng nước EPS',
  },
  {
    cmd: 'EPANET_COLOR',
    ribbon: 'Tô Màu & Nhãn',
    desc: 'Tô màu TrueColor cho nút/ống theo Áp lực, Vận tốc, Lưu lượng & tạo nhãn DBText trên DWG',
  },
  {
    cmd: 'EPANET_PROFILE',
    ribbon: 'Trắc Dọc HGL',
    desc: 'Vẽ trắc dọc cốt mặt đất và đường cột áp thủy lực (HGL) trực tiếp vào ModelSpace',
  },
  {
    cmd: 'EPANET_EXPORT',
    ribbon: 'Xuất .INP',
    desc: 'Xuất mô hình mạng từ bản vẽ AutoCAD sang tệp .INP chuẩn USEPA / OWA-EPANET',
  },
  {
    cmd: 'EPANET_CSV',
    ribbon: 'Xuất CSV',
    desc: 'Xuất bảng kết quả thủy lực toàn mạng sang định dạng CSV mở trực tiếp bằng Excel',
  },
];

export const AutoCadPluginView: React.FC = () => {
  const [files, setFiles] = useState<PluginSourceFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/plugin/files')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: PluginSourceFile[] = data.files || [];
        setFiles(list);
        if (list.length > 0) setSelectedPath(list[0].path);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopy = async () => {
    if (!currentFile) return;
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#0D1117] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero Header + Direct ZIP Download */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Gói Plugin AutoCAD .NET + Lõi OWA-EPANET 2.3
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Bộ mã nguồn C# / WPF đầy đủ chạy trực tiếp trong AutoCAD 2021–2024 (.NET 4.8) và AutoCAD 2025+ (.NET 8), liên kết P/Invoke đa luồng tới{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">epanet2.dll</span> biên dịch trực tiếp từ kho mã nguồn OWA-EPANET 2.3 này.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <span>AutoCAD 2021–2026 x64</span>
              <span aria-hidden="true">·</span>
              <span>WPF Dark PaletteSet + Native Ribbon</span>
              <span aria-hidden="true">·</span>
              <span>Autodesk .bundle Autoload</span>
            </div>
          </div>

          <div className="shrink-0">
            <a
              href="/api/plugin/download-zip"
              download="EpanetAutoCAD-2.3-Plugin.zip"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Tải trọn gói Plugin (.ZIP)
            </a>
          </div>
        </section>

        {/* 3-Step Windows Build & Install Guide */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-4 space-y-2">
            <div className="text-xs font-mono text-sky-600 dark:text-sky-400">01. Biên dịch lõi &amp; Plugin</div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Chạy script một chạm trên Windows
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Giải nén gói ZIP, mở Visual Studio Developer Prompt tại thư mục{' '}
              <span className="font-mono">autocad-plugin</span> và chạy{' '}
              <span className="font-mono text-slate-900 dark:text-slate-200">build-plugin.bat</span> để tự động biên dịch{' '}
              <span className="font-mono">epanet2.dll</span> bằng CMake cùng{' '}
              <span className="font-mono">EpanetAutoCAD.dll</span>.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-4 space-y-2">
            <div className="text-xs font-mono text-sky-600 dark:text-sky-400">02. Cài đặt tự động nạp</div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Thả thư mục .bundle vào AutoCAD
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Sao chép <span className="font-mono">dist\EpanetAutoCAD.bundle</span> vào{' '}
              <span className="font-mono text-slate-900 dark:text-slate-200">
                %APPDATA%\Autodesk\ApplicationPlugins\
              </span>{' '}
              để AutoCAD tự nhận diện cả phiên bản 2021–2024 và 2025+, hoặc nạp thủ công bằng lệnh{' '}
              <span className="font-mono">NETLOAD</span>.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] p-4 space-y-2">
            <div className="text-xs font-mono text-sky-600 dark:text-sky-400">03. Khởi chạy trong AutoCAD</div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dùng Ribbon EPANET 2.3 hoặc gõ lệnh
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Mở tab Ribbon <span className="font-semibold text-slate-900 dark:text-slate-200">EPANET 2.3</span> hoặc gõ{' '}
              <span className="font-mono text-slate-900 dark:text-slate-200">EPANET_UI</span> để mở bảng điều khiển WPF, chuyển đổi Polyline bản vẽ DWG sang mạng ống và chạy thủy lực ngay lập tức.
            </p>
          </div>
        </section>

        {/* Source Code Browser */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Trình duyệt mã nguồn Plugin AutoCAD ({files.length} tệp)
              </h2>
            </div>
            {currentFile && (
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Đã sao chép' : 'Sao chép tệp'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
            {/* File Tree List */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 overflow-y-auto max-h-[540px] divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading ? (
                <div className="p-4 text-xs text-slate-500">Đang tải danh sách mã nguồn...</div>
              ) : (
                files.map((file) => {
                  const active = currentFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors flex flex-col gap-0.5 ${
                        active
                          ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-mono text-xs font-medium truncate">
                        <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        <span className="truncate">{file.path.replace('autocad-plugin/', '')}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 pl-5">
                        {file.description}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Code Preview */}
            <div className="lg:col-span-8 flex flex-col min-w-0 bg-slate-950 text-slate-100 max-h-[540px]">
              {currentFile && (
                <>
                  <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
                    <span className="truncate">{currentFile.path}</span>
                    <span className="shrink-0 uppercase">{currentFile.language}</span>
                  </div>
                  <pre className="flex-1 overflow-auto p-4 text-xs font-mono leading-relaxed text-slate-200">
                    <code>{currentFile.content}</code>
                  </pre>
                </>
              )}
            </div>
          </div>
        </section>

        {/* AutoCAD Command Reference */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161E] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Danh sách lệnh AutoCAD tích hợp trong Plugin
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-[#161D28] border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Lệnh CommandLine</th>
                  <th className="px-4 py-2.5 font-medium">Nút trên Ribbon</th>
                  <th className="px-4 py-2.5 font-medium">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {AUTOCAD_COMMANDS.map((row) => (
                  <tr key={row.cmd}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                      {row.cmd}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.ribbon}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{row.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
