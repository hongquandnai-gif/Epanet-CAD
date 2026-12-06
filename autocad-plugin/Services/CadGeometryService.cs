using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Colors;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using EpanetAutoCAD.Models;

namespace EpanetAutoCAD.Services
{
    /// <summary>
    /// Handles all AutoCAD ModelSpace geometry, layers, XData metadata, CAD-to-EPANET polyline conversion,
    /// TrueColor hydraulic visualization, automatic DBText labels, and HGL longitudinal profiles.
    /// </summary>
    public class CadGeometryService
    {
        public const string RegAppName = "EPANET_CAD_PROPS";
        public const string LayerNodes = "EPANET_NODES";
        public const string LayerPipes = "EPANET_PIPES";
        public const string LayerPumps = "EPANET_PUMPS";
        public const string LayerValves = "EPANET_VALVES";
        public const string LayerLabels = "EPANET_LABELS";
        public const string LayerProfile = "EPANET_PROFILE";

        public void EnsureLayersAndRegApp(Database db, Transaction tr)
        {
            var regTable = (RegAppTable)tr.GetObject(db.RegAppTableId, OpenMode.ForRead);
            if (!regTable.Has(RegAppName))
            {
                regTable.UpgradeOpen();
                var reg = new RegAppTableRecord { Name = RegAppName };
                regTable.Add(reg);
                tr.AddNewlyCreatedDBObject(reg, true);
            }

            CreateLayerIfMissing(db, tr, LayerNodes, Color.FromRgb(56, 189, 248));
            CreateLayerIfMissing(db, tr, LayerPipes, Color.FromRgb(14, 165, 233));
            CreateLayerIfMissing(db, tr, LayerPumps, Color.FromRgb(245, 158, 11));
            CreateLayerIfMissing(db, tr, LayerValves, Color.FromRgb(168, 85, 247));
            CreateLayerIfMissing(db, tr, LayerLabels, Color.FromRgb(226, 232, 240));
            CreateLayerIfMissing(db, tr, LayerProfile, Color.FromRgb(16, 185, 129));
        }

        private static void CreateLayerIfMissing(Database db, Transaction tr, string name, Color color)
        {
            var lt = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            if (!lt.Has(name))
            {
                lt.UpgradeOpen();
                var ltr = new LayerTableRecord { Name = name, Color = color };
                lt.Add(ltr);
                tr.AddNewlyCreatedDBObject(ltr, true);
            }
        }

        /// <summary>
        /// Converts selected AutoCAD Line &amp; Polyline entities into an EPANET network
        /// with endpoint snapping and automatic geometric pipe length calculation.
        /// </summary>
        public EpanetNetwork ConvertSelectionToNetwork(Document doc, double snapTolerance = 0.25)
        {
            var ed = doc.Editor;
            var db = doc.Database;
            var network = new EpanetNetwork { Title = $"AutoCAD DWG ({Path.GetFileNameWithoutExtension(doc.Name)})" };

            var filter = new SelectionFilter(new[]
            {
                new TypedValue((int)DxfCode.Start, "LINE,LWPOLYLINE,POLYLINE")
            });
            var selOpts = new PromptSelectionOptions
            {
                MessageForAdding = "\nChọn các đường Line/Polyline đại diện cho tuyến ống EPANET: "
            };
            var selRes = ed.GetSelection(selOpts, filter);
            if (selRes.Status != PromptStatus.OK) return network;

            int nextNodeIdx = 1;
            int nextPipeIdx = 1;

            NetworkNode GetOrCreateNode(Point3d pt)
            {
                foreach (var existing in network.Nodes)
                {
                    double dx = existing.X - pt.X;
                    double dy = existing.Y - pt.Y;
                    if (Math.Sqrt(dx * dx + dy * dy) <= snapTolerance)
                        return existing;
                }
                var node = new NetworkNode
                {
                    Id = $"J{nextNodeIdx++}",
                    Kind = network.Nodes.Count == 0 ? NodeKind.Reservoir : NodeKind.Junction,
                    X = pt.X,
                    Y = pt.Y,
                    Elevation = pt.Z,
                    Head = network.Nodes.Count == 0 ? Math.Max(pt.Z + 45.0, 50.0) : 0,
                    BaseDemand = network.Nodes.Count == 0 ? 0 : 2.5
                };
                network.Nodes.Add(node);
                return node;
            }

            using (var tr = db.TransactionManager.StartTransaction())
            {
                EnsureLayersAndRegApp(db, tr);
                foreach (SelectedObject so in selRes.Value)
                {
                    if (so == null) continue;
                    var ent = tr.GetObject(so.ObjectId, OpenMode.ForWrite) as Entity;
                    if (ent is Curve curve)
                    {
                        var startPt = curve.StartPoint;
                        var endPt = curve.EndPoint;
                        double length = curve.GetDistanceAtParameter(curve.EndParam);

                        var n1 = GetOrCreateNode(startPt);
                        var n2 = GetOrCreateNode(endPt);
                        if (n1.Id == n2.Id) continue;

                        var pipe = new NetworkLink
                        {
                            Id = $"P{nextPipeIdx++}",
                            Kind = LinkKind.Pipe,
                            FromNode = n1.Id,
                            ToNode = n2.Id,
                            Length = Math.Max(1.0, Math.Round(length, 2)),
                            Diameter = 150,
                            Roughness = 110,
                            Status = "Open",
                            AutoCadHandle = ent.Handle.ToString()
                        };
                        network.Links.Add(pipe);

                        ent.Layer = LayerPipes;
                        AttachXData(ent, $"LINK|PIPE|{pipe.Id}|{pipe.Diameter}|{pipe.Roughness}");
                    }
                }
                tr.Commit();
            }

            ed.WriteMessage($"\n[EpanetCAD] Đã chuyển đổi thành công {network.Nodes.Count} nút và {network.Links.Count} đoạn ống từ bản vẽ AutoCAD.\n");
            return network;
        }

        /// <summary>
        /// Draws an entire EPANET network into AutoCAD ModelSpace with color-coded layers &amp; XData.
        /// </summary>
        public void DrawNetworkInAutoCAD(Document doc, EpanetNetwork network)
        {
            var db = doc.Database;
            var nodeMap = network.Nodes.ToDictionary(n => n.Id, n => n);

            using (var dl = doc.LockDocument())
            using (var tr = db.TransactionManager.StartTransaction())
            {
                EnsureLayersAndRegApp(db, tr);
                var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead);
                var ms = (BlockTableRecord)tr.GetObject(bt[BlockTableRecord.ModelSpace], OpenMode.ForWrite);

                foreach (var link in network.Links)
                {
                    if (!nodeMap.TryGetValue(link.FromNode, out var n1) || !nodeMap.TryGetValue(link.ToNode, out var n2))
                        continue;

                    var pl = new Polyline();
                    int idx = 0;
                    pl.AddVertexAt(idx++, new Point2d(n1.X, n1.Y), 0, 0, 0);
                    foreach (var v in link.Vertices)
                        pl.AddVertexAt(idx++, new Point2d(v.X, v.Y), 0, 0, 0);
                    pl.AddVertexAt(idx, new Point2d(n2.X, n2.Y), 0, 0, 0);

                    pl.Layer = link.Kind == LinkKind.Pump ? LayerPumps : link.Kind == LinkKind.Valve ? LayerValves : LayerPipes;
                    ms.AppendEntity(pl);
                    tr.AddNewlyCreatedDBObject(pl, true);
                    link.AutoCadHandle = pl.Handle.ToString();
                    AttachXData(pl, $"LINK|{link.Kind.ToString().ToUpperInvariant()}|{link.Id}|{link.Diameter}|{link.Roughness}");
                }

                foreach (var node in network.Nodes)
                {
                    Entity marker = node.Kind switch
                    {
                        NodeKind.Reservoir => CreatePolygonMarker(node.X, node.Y, 1.8, 4),
                        NodeKind.Tank => CreatePolygonMarker(node.X, node.Y, 1.6, 6),
                        _ => new Circle(new Point3d(node.X, node.Y, node.Elevation), Vector3d.ZAxis, 1.0)
                    };
                    marker.Layer = LayerNodes;
                    ms.AppendEntity(marker);
                    tr.AddNewlyCreatedDBObject(marker, true);
                    node.AutoCadHandle = marker.Handle.ToString();
                    AttachXData(marker, $"NODE|{node.Kind.ToString().ToUpperInvariant()}|{node.Id}|{node.Elevation}|{node.BaseDemand}");
                }

                tr.Commit();
            }
            doc.Editor.WriteMessage($"\n[EpanetCAD] Đã vẽ {network.Nodes.Count} nút và {network.Links.Count} tuyến ống vào ModelSpace.\n");
        }

        /// <summary>
        /// Applies TrueColor hydraulic heatmaps &amp; DBText result labels directly onto AutoCAD DWG entities.
        /// </summary>
        public void ApplyHydraulicColorsAndLabels(Document doc, EpanetNetwork network, TimestepResult step, ThematicMetric metric, double textHeight = 1.8)
        {
            var db = doc.Database;
            var nodeMap = network.Nodes.ToDictionary(n => n.Id, n => n);

            var nodeVals = step.Nodes.Values.Select(n => metric switch
            {
                ThematicMetric.Head => n.Head,
                ThematicMetric.Quality => n.Quality,
                _ => n.Pressure
            }).ToList();
            double nMin = nodeVals.Count > 0 ? nodeVals.Min() : 0;
            double nMax = nodeVals.Count > 0 ? nodeVals.Max() : 1;

            var linkVals = step.Links.Values.Select(l => metric switch
            {
                ThematicMetric.Flow => Math.Abs(l.Flow),
                ThematicMetric.Headloss => Math.Abs(l.Headloss),
                ThematicMetric.Quality => l.Quality,
                _ => Math.Abs(l.Velocity)
            }).ToList();
            double lMin = linkVals.Count > 0 ? linkVals.Min() : 0;
            double lMax = linkVals.Count > 0 ? linkVals.Max() : 1;

            using (var dl = doc.LockDocument())
            using (var tr = db.TransactionManager.StartTransaction())
            {
                EnsureLayersAndRegApp(db, tr);
                var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead);
                var ms = (BlockTableRecord)tr.GetObject(bt[BlockTableRecord.ModelSpace], OpenMode.ForWrite);

                // Clear previous auto-generated labels on EPANET_LABELS layer
                foreach (ObjectId objId in ms)
                {
                    if (tr.GetObject(objId, OpenMode.ForRead) is DBText existing && existing.Layer == LayerLabels)
                    {
                        existing.UpgradeOpen();
                        existing.Erase();
                    }
                }

                foreach (var node in network.Nodes)
                {
                    if (!step.Nodes.TryGetValue(node.Id, out var res)) continue;
                    double val = metric == ThematicMetric.Head ? res.Head : metric == ThematicMetric.Quality ? res.Quality : res.Pressure;
                    var col = MapRampColor(val, nMin, nMax);

                    if (TryGetEntityByHandle(db, tr, node.AutoCadHandle, out var ent))
                    {
                        ent.UpgradeOpen();
                        ent.Color = col;
                    }

                    var label = new DBText
                    {
                        Position = new Point3d(node.X + textHeight * 0.8, node.Y + textHeight * 0.6, 0),
                        Height = textHeight,
                        TextString = $"{node.Id}: P={res.Pressure:F1}",
                        Layer = LayerLabels,
                        Color = col
                    };
                    ms.AppendEntity(label);
                    tr.AddNewlyCreatedDBObject(label, true);
                }

                foreach (var link in network.Links)
                {
                    if (!step.Links.TryGetValue(link.Id, out var res)) continue;
                    double val = metric == ThematicMetric.Flow ? Math.Abs(res.Flow)
                        : metric == ThematicMetric.Headloss ? Math.Abs(res.Headloss)
                        : metric == ThematicMetric.Quality ? res.Quality
                        : Math.Abs(res.Velocity);
                    var col = MapRampColor(val, lMin, lMax);

                    if (TryGetEntityByHandle(db, tr, link.AutoCadHandle, out var ent))
                    {
                        ent.UpgradeOpen();
                        ent.Color = col;
                    }

                    if (nodeMap.TryGetValue(link.FromNode, out var n1) && nodeMap.TryGetValue(link.ToNode, out var n2))
                    {
                        var mid = new Point3d((n1.X + n2.X) / 2.0, (n1.Y + n2.Y) / 2.0, 0);
                        var label = new DBText
                        {
                            Position = mid,
                            Height = textHeight * 0.85,
                            TextString = $"{link.Id}: Q={Math.Abs(res.Flow):F1} V={res.Velocity:F2}",
                            Layer = LayerLabels,
                            Color = col
                        };
                        ms.AppendEntity(label);
                        tr.AddNewlyCreatedDBObject(label, true);
                    }
                }

                tr.Commit();
            }
        }

        /// <summary>
        /// Draws a Hydraulic Grade Line (HGL) &amp; Ground Elevation longitudinal profile in ModelSpace.
        /// </summary>
        public void DrawHglProfile(Document doc, IReadOnlyList<NetworkNode> pathNodes, TimestepResult step, Point3d origin)
        {
            if (pathNodes.Count < 2) return;
            var db = doc.Database;

            using (var dl = doc.LockDocument())
            using (var tr = db.TransactionManager.StartTransaction())
            {
                EnsureLayersAndRegApp(db, tr);
                var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead);
                var ms = (BlockTableRecord)tr.GetObject(bt[BlockTableRecord.ModelSpace], OpenMode.ForWrite);

                var groundPl = new Polyline { Layer = LayerProfile, Color = Color.FromRgb(148, 163, 184) };
                var hglPl = new Polyline { Layer = LayerProfile, Color = Color.FromRgb(14, 165, 233) };

                double cumDist = 0;
                double baseElev = pathNodes.Min(n => n.Elevation) - 5.0;

                for (int i = 0; i < pathNodes.Count; i++)
                {
                    if (i > 0)
                    {
                        double dx = pathNodes[i].X - pathNodes[i - 1].X;
                        double dy = pathNodes[i].Y - pathNodes[i - 1].Y;
                        cumDist += Math.Sqrt(dx * dx + dy * dy);
                    }
                    double gY = pathNodes[i].Elevation - baseElev;
                    double hY = step.Nodes.TryGetValue(pathNodes[i].Id, out var r) ? r.Head - baseElev : gY;

                    groundPl.AddVertexAt(i, new Point2d(origin.X + cumDist, origin.Y + gY), 0, 0, 0);
                    hglPl.AddVertexAt(i, new Point2d(origin.X + cumDist, origin.Y + hY), 0, 0, 0);
                }

                ms.AppendEntity(groundPl);
                tr.AddNewlyCreatedDBObject(groundPl, true);
                ms.AppendEntity(hglPl);
                tr.AddNewlyCreatedDBObject(hglPl, true);
                tr.Commit();
            }
        }

        private static Polyline CreatePolygonMarker(double cx, double cy, double r, int sides)
        {
            var pl = new Polyline { Closed = true };
            for (int i = 0; i < sides; i++)
            {
                double ang = (2 * Math.PI * i) / sides + Math.PI / 4;
                pl.AddVertexAt(i, new Point2d(cx + r * Math.Cos(ang), cy + r * Math.Sin(ang)), 0, 0, 0);
            }
            return pl;
        }

        private static void AttachXData(Entity ent, string payload)
        {
            using var rb = new ResultBuffer(
                new TypedValue((int)DxfCode.ExtendedDataRegAppName, RegAppName),
                new TypedValue((int)DxfCode.ExtendedDataAsciiString, payload)
            );
            ent.XData = rb;
        }

        private static bool TryGetEntityByHandle(Database db, Transaction tr, string handleHex, out Entity entity)
        {
            entity = null!;
            if (string.IsNullOrWhiteSpace(handleHex)) return false;
            if (!long.TryParse(handleHex, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out long val))
                return false;
            if (!db.TryGetObjectId(new Handle(val), out ObjectId id) || id.IsErased)
                return false;
            entity = (Entity)tr.GetObject(id, OpenMode.ForRead);
            return entity != null;
        }

        private static Color MapRampColor(double value, double min, double max)
        {
            double t = (max - min) > 1e-6 ? Math.Clamp((value - min) / (max - min), 0.0, 1.0) : 0.5;
            if (t < 0.33) return Color.FromRgb(14, 165, 233);   // Sky Cyan
            if (t < 0.66) return Color.FromRgb(16, 185, 129);   // Emerald
            if (t < 0.85) return Color.FromRgb(245, 158, 11);   // Amber
            return Color.FromRgb(239, 68, 68);                  // Crimson
        }
    }
}
