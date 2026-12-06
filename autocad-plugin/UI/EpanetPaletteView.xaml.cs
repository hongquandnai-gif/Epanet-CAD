using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using Microsoft.Win32;
using Autodesk.AutoCAD.ApplicationServices;
using EpanetAutoCAD.Models;
using EpanetAutoCAD.Services;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Application;

namespace EpanetAutoCAD.UI
{
    public partial class EpanetPaletteView : UserControl
    {
        private readonly HydraulicEngineService _engine = new();
        private readonly CadGeometryService _cad = new();
        private EpanetNetwork _network = new();
        private SimulationOutput? _lastOutput;

        public EpanetPaletteView()
        {
            InitializeComponent();
        }

        public void SetNetwork(EpanetNetwork network)
        {
            _network = network;
            StatusText.Text = $"Mạng hiện tại: {_network.Nodes.Count} nút · {_network.Links.Count} đoạn ống";
        }

        public void SetSimulationOutput(SimulationOutput output)
        {
            _lastOutput = output;
            StatusText.Text = output.Message;
            if (output.Success && output.Timesteps.Count > 0)
            {
                TimeSlider.Maximum = Math.Max(0, output.Timesteps.Count - 1);
                TimeSlider.Value = 0;
                RefreshTables(0);
            }
        }

        private void OnConvertCadClick(object sender, RoutedEventArgs e)
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null) return;
            doc.SendStringToExecute("EPANET_CONVERT ", true, false, false);
        }

        private void OnImportInpClick(object sender, RoutedEventArgs e)
        {
            var dlg = new OpenFileDialog { Filter = "EPANET Input (*.inp)|*.inp", Title = "Chọn tệp mạng EPANET (.INP)" };
            if (dlg.ShowDialog() != true) return;
            var output = _engine.RunSimulation(dlg.FileName);
            SetSimulationOutput(output);
        }

        private void OnExportInpClick(object sender, RoutedEventArgs e)
        {
            var dlg = new SaveFileDialog { Filter = "EPANET Input (*.inp)|*.inp", FileName = "network_autocad.inp" };
            if (dlg.ShowDialog() != true) return;
            _engine.WriteInpFile(_network, dlg.FileName);
            StatusText.Text = $"Đã xuất .INP: {Path.GetFileName(dlg.FileName)}";
        }

        private void OnRunSimulationClick(object sender, RoutedEventArgs e)
        {
            if (_network.Nodes.Count == 0)
            {
                StatusText.Text = "Chưa có dữ liệu mạng. Hãy chuyển đổi Polyline CAD hoặc nhập tệp .INP.";
                return;
            }
            string tempInp = Path.Combine(Path.GetTempPath(), "epanet_autocad_active.inp");
            _engine.WriteInpFile(_network, tempInp);
            var output = _engine.RunSimulation(tempInp);
            SetSimulationOutput(output);
            if (output.Success) OnApplyColorClick(sender, e);
        }

        private void OnApplyColorClick(object sender, RoutedEventArgs e)
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null || _lastOutput == null || _lastOutput.Timesteps.Count == 0) return;
            int idx = Math.Clamp((int)TimeSlider.Value, 0, _lastOutput.Timesteps.Count - 1);
            var metric = (ThematicMetric)Math.Max(0, MetricCombo.SelectedIndex);
            _cad.ApplyHydraulicColorsAndLabels(doc, _network, _lastOutput.Timesteps[idx], metric);
            StatusText.Text = $"Đã tô màu & gán nhãn DWG theo {metric} tại {TimeLabel.Text}";
        }

        private void OnDrawProfileClick(object sender, RoutedEventArgs e)
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc == null) return;
            doc.SendStringToExecute("EPANET_PROFILE ", true, false, false);
        }

        private void OnExportCsvClick(object sender, RoutedEventArgs e)
        {
            if (_lastOutput == null || _lastOutput.Timesteps.Count == 0) return;
            var dlg = new SaveFileDialog { Filter = "CSV Excel (*.csv)|*.csv", FileName = "epanet_results.csv" };
            if (dlg.ShowDialog() != true) return;
            int idx = Math.Clamp((int)TimeSlider.Value, 0, _lastOutput.Timesteps.Count - 1);
            _engine.ExportResultsCsv(_lastOutput.Timesteps[idx], dlg.FileName);
            StatusText.Text = $"Đã xuất bảng CSV: {Path.GetFileName(dlg.FileName)}";
        }

        private void OnMetricChanged(object sender, SelectionChangedEventArgs e)
        {
            if (IsLoaded && _lastOutput != null) OnApplyColorClick(sender, e);
        }

        private void OnTimeSliderChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
        {
            if (!IsLoaded || _lastOutput == null || _lastOutput.Timesteps.Count == 0) return;
            int idx = Math.Clamp((int)e.NewValue, 0, _lastOutput.Timesteps.Count - 1);
            RefreshTables(idx);
        }

        private void RefreshTables(int idx)
        {
            if (_lastOutput == null || idx >= _lastOutput.Timesteps.Count) return;
            var step = _lastOutput.Timesteps[idx];
            var ts = TimeSpan.FromSeconds(step.TimeSeconds);
            TimeLabel.Text = $"{(int)ts.TotalHours:D2}:{ts.Minutes:D2}";
            NodesGrid.ItemsSource = step.Nodes.Values.ToList();
            LinksGrid.ItemsSource = step.Links.Values.ToList();
        }
    }
}
