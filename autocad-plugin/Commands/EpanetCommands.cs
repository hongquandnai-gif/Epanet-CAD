using System;
using System.IO;
using System.Linq;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using EpanetAutoCAD.Models;
using EpanetAutoCAD.Services;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Application;

[assembly: CommandClass(typeof(EpanetAutoCAD.Commands.EpanetCommands))]

namespace EpanetAutoCAD.Commands
{
    /// <summary>
    /// AutoCAD CommandLine commands exposing the full EPANET 2.3 CAD workflow.
    /// </summary>
    public class EpanetCommands
    {
        private static readonly CadGeometryService Cad = new();
        private static readonly HydraulicEngineService Engine = new();
        private static EpanetNetwork _activeNetwork = new();
        private static SimulationOutput? _lastOutput;

        [CommandMethod("EPANET_UI")]
        public void ShowUi() => PluginApp.ShowPalette();

        [CommandMethod("EPANET_CONVERT")]
        public void ConvertPolylines()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null) return;
            _activeNetwork = Cad.ConvertSelectionToNetwork(doc);
            PluginApp.ShowPalette();
            PluginApp.PaletteView?.SetNetwork(_activeNetwork);
        }

        [CommandMethod("EPANET_RUN")]
        public void RunHydraulics()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null) return;
            if (_activeNetwork.Nodes.Count == 0)
            {
                doc.Editor.WriteMessage("\n[EpanetCAD] Chưa có mạng ống. Hãy chạy EPANET_CONVERT hoặc EPANET_IMPORT trước.\n");
                return;
            }
            string inp = Path.Combine(Path.GetTempPath(), "epanet_autocad_cmd.inp");
            Engine.WriteInpFile(_activeNetwork, inp);
            _lastOutput = Engine.RunSimulation(inp);
            doc.Editor.WriteMessage($"\n[EpanetCAD] {_lastOutput.Message}\n");
            PluginApp.PaletteView?.SetSimulationOutput(_lastOutput);
            if (_lastOutput.Success && _lastOutput.Timesteps.Count > 0)
                Cad.ApplyHydraulicColorsAndLabels(doc, _activeNetwork, _lastOutput.Timesteps[0], ThematicMetric.Pressure);
        }

        [CommandMethod("EPANET_COLOR")]
        public void ApplyThematicColor()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null || _lastOutput == null || _lastOutput.Timesteps.Count == 0) return;
            Cad.ApplyHydraulicColorsAndLabels(doc, _activeNetwork, _lastOutput.Timesteps[0], ThematicMetric.Pressure);
            doc.Editor.WriteMessage("\n[EpanetCAD] Đã cập nhật màu sắc và nhãn áp lực/lưu lượng trên DWG.\n");
        }

        [CommandMethod("EPANET_PROFILE")]
        public void DrawProfile()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null || _lastOutput == null || _lastOutput.Timesteps.Count == 0)
            {
                doc?.Editor.WriteMessage("\n[EpanetCAD] Vui lòng chạy EPANET_RUN trước khi vẽ trắc dọc HGL.\n");
                return;
            }
            var ptRes = doc.Editor.GetPoint("\nChọn điểm chèn gốc cho trắc dọc cột áp (HGL): ");
            if (ptRes.Status != PromptStatus.OK) return;
            Cad.DrawHglProfile(doc, _activeNetwork.Nodes.Take(12).ToList(), _lastOutput.Timesteps[0], ptRes.Value);
            doc.Editor.WriteMessage("\n[EpanetCAD] Đã vẽ trắc dọc cốt mặt đất và đường cột áp thủy lực (HGL).\n");
        }

        [CommandMethod("EPANET_EXPORT")]
        public void ExportInp()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null) return;
            string outPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "EpanetCAD_Export.inp");
            Engine.WriteInpFile(_activeNetwork, outPath);
            doc.Editor.WriteMessage($"\n[EpanetCAD] Đã xuất tệp .INP ra: {outPath}\n");
        }

        [CommandMethod("EPANET_CSV")]
        public void ExportCsv()
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null || _lastOutput == null || _lastOutput.Timesteps.Count == 0) return;
            string outPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "EpanetCAD_Results.csv");
            Engine.ExportResultsCsv(_lastOutput.Timesteps[0], outPath);
            doc.Editor.WriteMessage($"\n[EpanetCAD] Đã xuất báo cáo Excel CSV ra: {outPath}\n");
        }
    }
}
