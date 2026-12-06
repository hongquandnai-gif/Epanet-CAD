import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import archiver from 'archiver';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const NATIVE_BIN = path.join(ROOT_DIR, 'native', 'epanet_json_runner');
const EXAMPLES_DIR = path.join(ROOT_DIR, 'example-networks');
const PLUGIN_DIR = path.join(ROOT_DIR, 'autocad-plugin');

const PLUGIN_FILE_CATALOG: Array<{ relPath: string; language: string; description: string }> = [
  {
    relPath: 'EpanetAutoCAD.csproj',
    language: 'xml',
    description: 'Cấu hình Multi-target .NET 8 (AutoCAD 2025+) & .NET 4.8 (AutoCAD 2021–2024) + WPF',
  },
  {
    relPath: 'Native/EpanetNative.cs',
    language: 'csharp',
    description: 'P/Invoke đa luồng gọi trực tiếp OWA-EPANET 2.3 (epanet2.dll / EN_Project API)',
  },
  {
    relPath: 'Models/NetworkModels.cs',
    language: 'csharp',
    description: 'Mô hình dữ liệu Nút, Ống, Bơm, Van, Tùy chọn và Kết quả chuỗi thời gian EPS',
  },
  {
    relPath: 'Services/HydraulicEngineService.cs',
    language: 'csharp',
    description: 'Dịch vụ xuất .INP, chạy mô phỏng thủy lực & chất lượng nước, xuất CSV Excel',
  },
  {
    relPath: 'Services/CadGeometryService.cs',
    language: 'csharp',
    description: 'Chuyển đổi Line/Polyline CAD sang EPANET, tô màu TrueColor, gán nhãn & vẽ trắc dọc HGL',
  },
  {
    relPath: 'UI/EpanetPaletteView.xaml',
    language: 'xml',
    description: 'Giao diện WPF nền tối hiện đại gắn dockable (PaletteSet) trong AutoCAD',
  },
  {
    relPath: 'UI/EpanetPaletteView.xaml.cs',
    language: 'csharp',
    description: 'Xử lý sự kiện WPF Palette, thanh trượt thời gian EPS và bảng kết quả DataGrid',
  },
  {
    relPath: 'PluginApp.cs',
    language: 'csharp',
    description: 'Điểm khởi chạy AutoCAD (IExtensionApplication) tạo Tab Ribbon EPANET 2.3 và PaletteSet',
  },
  {
    relPath: 'Commands/EpanetCommands.cs',
    language: 'csharp',
    description: 'Bộ lệnh AutoCAD: EPANET_UI, EPANET_CONVERT, EPANET_RUN, EPANET_COLOR, EPANET_PROFILE',
  },
  {
    relPath: 'PackageContents.xml',
    language: 'xml',
    description: 'Tệp cấu hình Autodesk .bundle tự động nạp plugin khi mở AutoCAD (không cần NETLOAD)',
  },
  {
    relPath: 'build-plugin.bat',
    language: 'batch',
    description: 'Script biên dịch một chạm: build epanet2.dll bằng CMake + build DLL + đóng gói .bundle',
  },
  {
    relPath: 'README_AUTOCAD.md',
    language: 'markdown',
    description: 'Hướng dẫn biên dịch và cài đặt chi tiết trên Windows AutoCAD 2021–2026',
  },
];

async function ensureNativeRunner(): Promise<string> {
  if (fs.existsSync(NATIVE_BIN)) {
    return NATIVE_BIN;
  }
  const srcFiles = (await fsp.readdir(path.join(ROOT_DIR, 'src')))
    .filter((f) => f.endsWith('.c'))
    .map((f) => path.join(ROOT_DIR, 'src', f));
  const utilFiles = (await fsp.readdir(path.join(ROOT_DIR, 'src', 'util')))
    .filter((f) => f.endsWith('.c'))
    .map((f) => path.join(ROOT_DIR, 'src', 'util', f));

  await execFileAsync('gcc', [
    '-O2',
    `-I${path.join(ROOT_DIR, 'include')}`,
    `-I${path.join(ROOT_DIR, 'src')}`,
    `-I${path.join(ROOT_DIR, 'src', 'util')}`,
    path.join(ROOT_DIR, 'native', 'epanet_json_runner.c'),
    ...srcFiles,
    ...utilFiles,
    '-lm',
    '-o',
    NATIVE_BIN,
  ]);
  return NATIVE_BIN;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Ensure native OWA-EPANET 2.3 runner is ready on boot
  ensureNativeRunner().catch((err) => {
    console.warn('[EpanetCAD] Native EPANET runner build warning:', err.message);
  });

  // 1. List built-in OWA-EPANET example networks
  app.get('/api/examples', async (_req, res) => {
    try {
      const files = (await fsp.readdir(EXAMPLES_DIR))
        .filter((f) => f.toLowerCase().endsWith('.inp'))
        .sort();
      const descriptions: Record<string, string> = {
        'Net1.inp': 'Mạng mẫu EPANET 1 — 9 nút, 1 hồ, 1 bể, 1 bơm, phân tích Clo dư 24 giờ',
        'Net2.inp': 'Mạng mẫu EPANET 2 — Mạng phân phối đô thị 35 nút, 40 tuyến ống, 55 giờ EPS',
        'Net3.inp': 'Mạng mẫu EPANET 3 — Hệ thống lớn 92 nút, 2 nguồn, 3 bể chứa, 2 trạm bơm',
      };
      res.json({
        examples: files.map((name) => ({
          name,
          description: descriptions[name] || 'Mạng mẫu EPANET chuẩn',
        })),
      });
    } catch (err) {
      res.status(500).json({ error: 'Không thể đọc danh sách mạng mẫu EPANET.' });
    }
  });

  // 2. Fetch specific example network .INP
  app.get('/api/examples/:name', async (req, res) => {
    const safeName = path.basename(req.params.name);
    if (!/^[A-Za-z0-9_.-]+\.inp$/i.test(safeName)) {
      return res.status(400).json({ error: 'Tên tệp không hợp lệ.' });
    }
    const targetPath = path.join(EXAMPLES_DIR, safeName);
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Không tìm thấy tệp mạng mẫu.' });
    }
    const content = await fsp.readFile(targetPath, 'utf-8');
    res.json({ name: safeName, content });
  });

  // 3. Run real OWA-EPANET 2.3 C hydraulic & water quality simulation
  app.post('/api/simulate', async (req, res) => {
    const inpContent = typeof req.body?.inp === 'string' ? req.body.inp : '';
    if (!inpContent.trim()) {
      return res.status(400).json({ ok: false, error: 'Nội dung tệp .INP trống.' });
    }
    if (inpContent.length > 5_000_000) {
      return res.status(413).json({ ok: false, error: 'Tệp .INP vượt quá kích thước cho phép (5MB).' });
    }

    const runId = crypto.randomBytes(8).toString('hex');
    const inpPath = path.join(os.tmpdir(), `epanet_${runId}.inp`);
    const rptPath = path.join(os.tmpdir(), `epanet_${runId}.rpt`);

    try {
      const binPath = await ensureNativeRunner();
      await fsp.writeFile(inpPath, inpContent, 'utf-8');

      const { stdout } = await execFileAsync(binPath, [inpPath, rptPath], {
        maxBuffer: 25 * 1024 * 1024,
        timeout: 20_000,
      });

      const parsed = JSON.parse(stdout);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi chạy lõi thủy lực EPANET.';
      res.status(500).json({ ok: false, error: message, timesteps: [] });
    } finally {
      fsp.unlink(inpPath).catch(() => {});
      fsp.unlink(rptPath).catch(() => {});
    }
  });

  // 4. List AutoCAD .NET Plugin source files
  app.get('/api/plugin/files', async (_req, res) => {
    try {
      const files = await Promise.all(
        PLUGIN_FILE_CATALOG.map(async (item) => {
          const fullPath = path.join(PLUGIN_DIR, item.relPath);
          const content = fs.existsSync(fullPath) ? await fsp.readFile(fullPath, 'utf-8') : '';
          return {
            path: `autocad-plugin/${item.relPath}`,
            language: item.language,
            description: item.description,
            content,
          };
        })
      );
      res.json({ files });
    } catch {
      res.status(500).json({ error: 'Không thể đọc mã nguồn plugin AutoCAD.' });
    }
  });

  // 5. Stream downloadable ZIP package containing AutoCAD Plugin + OWA-EPANET 2.3 C Engine
  app.get('/api/plugin/download-zip', (_req, res) => {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="EpanetAutoCAD-2.3-Plugin.zip"');

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err) => {
      if (!res.headersSent) res.status(500).json({ error: err.message });
    });

    archive.pipe(res);
    archive.directory(PLUGIN_DIR, 'EpanetAutoCAD/autocad-plugin');
    archive.directory(path.join(ROOT_DIR, 'include'), 'EpanetAutoCAD/include');
    archive.directory(path.join(ROOT_DIR, 'src'), 'EpanetAutoCAD/src');
    archive.directory(path.join(ROOT_DIR, 'run'), 'EpanetAutoCAD/run');
    archive.directory(path.join(ROOT_DIR, 'cmake'), 'EpanetAutoCAD/cmake');
    archive.directory(EXAMPLES_DIR, 'EpanetAutoCAD/example-networks');
    if (fs.existsSync(path.join(ROOT_DIR, 'CMakeLists.txt'))) {
      archive.file(path.join(ROOT_DIR, 'CMakeLists.txt'), { name: 'EpanetAutoCAD/CMakeLists.txt' });
    }
    if (fs.existsSync(path.join(ROOT_DIR, 'LICENSE'))) {
      archive.file(path.join(ROOT_DIR, 'LICENSE'), { name: 'EpanetAutoCAD/LICENSE' });
    }
    archive.finalize();
  });

  // Mount Vite dev middleware or serve static build
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(ROOT_DIR, 'dist'));
  if (isProd) {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[EpanetCAD] Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
