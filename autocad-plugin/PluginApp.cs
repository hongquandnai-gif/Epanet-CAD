using System;
using System.Windows.Input;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Runtime;
using Autodesk.AutoCAD.Windows;
using Autodesk.Windows;
using EpanetAutoCAD.UI;
using AcadApp = Autodesk.AutoCAD.ApplicationServices.Application;

[assembly: ExtensionApplication(typeof(EpanetAutoCAD.PluginApp))]

namespace EpanetAutoCAD
{
    /// <summary>
    /// AutoCAD ExtensionApplication entry point: builds the native "EPANET 2.3" Ribbon Tab
    /// and hosts the dockable WPF PaletteSet.
    /// </summary>
    public class PluginApp : IExtensionApplication
    {
        private static PaletteSet? _paletteSet;
        public static EpanetPaletteView? PaletteView { get; private set; }

        public void Initialize()
        {
            ComponentManager.ItemInitialized += OnRibbonInitialized;
            if (ComponentManager.Ribbon != null)
                CreateRibbonTab();

            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            doc?.Editor.WriteMessage("\n[EpanetCAD 2.3] Plugin thủy lực OWA-EPANET đã sẵn sàng. Gõ lệnh EPANET_UI để mở bảng điều khiển.\n");
        }

        public void Terminate()
        {
            ComponentManager.ItemInitialized -= OnRibbonInitialized;
            _paletteSet?.Dispose();
        }

        public static void ShowPalette()
        {
            if (_paletteSet == null)
            {
                _paletteSet = new PaletteSet("EpanetCAD 2.3", new Guid("7E2A5C44-9F1E-42B7-9D8A-1F2E3D4C5B6A"))
                {
                    Style = PaletteSetStyles.ShowAutoHideButton | PaletteSetStyles.ShowCloseButton | PaletteSetStyles.ShowPropertiesMenu,
                    MinimumSize = new System.Drawing.Size(340, 520),
                    DockEnabled = DockSides.Left | DockSides.Right
                };
                PaletteView = new EpanetPaletteView();
                _paletteSet.AddVisual("Bảng Điều Khiển Thủy Lực", PaletteView);
            }
            _paletteSet.Visible = true;
            _paletteSet.KeepFocus = true;
        }

        private void OnRibbonInitialized(object? sender, RibbonItemEventArgs e)
        {
            if (ComponentManager.Ribbon != null)
            {
                CreateRibbonTab();
                ComponentManager.ItemInitialized -= OnRibbonInitialized;
            }
        }

        private static void CreateRibbonTab()
        {
            var ribbon = ComponentManager.Ribbon;
            if (ribbon == null) return;
            foreach (var existing in ribbon.Tabs)
                if (existing.Id == "ID_EPANET_CAD_TAB") return;

            var tab = new RibbonTab { Title = "EPANET 2.3", Id = "ID_EPANET_CAD_TAB" };
            ribbon.Tabs.Add(tab);

            tab.Panels.Add(BuildPanel("Mô Hình CAD", new[]
            {
                ("Bảng EPANET", "EPANET_UI "),
                ("Chuyển Polyline", "EPANET_CONVERT "),
                ("Nhập .INP", "EPANET_IMPORT "),
                ("Xuất .INP", "EPANET_EXPORT ")
            }));

            tab.Panels.Add(BuildPanel("Mô Phỏng & Kết Quả", new[]
            {
                ("Chạy Thủy Lực", "EPANET_RUN "),
                ("Tô Màu & Nhãn", "EPANET_COLOR "),
                ("Trắc Dọc HGL", "EPANET_PROFILE "),
                ("Xuất CSV", "EPANET_CSV ")
            }));
        }

        private static RibbonPanel BuildPanel(string title, (string Label, string Cmd)[] items)
        {
            var src = new RibbonPanelSource { Title = title };
            foreach (var (label, cmd) in items)
            {
                var btn = new RibbonButton
                {
                    Text = label,
                    ShowText = true,
                    Size = RibbonItemSize.Large,
                    Orientation = System.Windows.Controls.Orientation.Vertical,
                    CommandHandler = new AcadCommandHandler(cmd)
                };
                src.Items.Add(btn);
            }
            return new RibbonPanel { Source = src };
        }

        private sealed class AcadCommandHandler : ICommand
        {
            private readonly string _cmd;
            public AcadCommandHandler(string cmd) => _cmd = cmd;
            public event EventHandler? CanExecuteChanged { add { } remove { } }
            public bool CanExecute(object? parameter) => true;
            public void Execute(object? parameter)
            {
                AcadApp.DocumentManager.MdiActiveDocument?.SendStringToExecute(_cmd, true, false, false);
            }
        }
    }
}
