using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using EpanetAutoCAD.Models;
using EpanetAutoCAD.Native;

namespace EpanetAutoCAD.Services
{
    /// <summary>
    /// Orchestrates OWA-EPANET 2.3 hydraulic & water quality runs via epanet2.dll,
    /// generates .INP files from AutoCAD network models, and exports CSV tables.
    /// </summary>
    public class HydraulicEngineService
    {
        public string WriteInpFile(EpanetNetwork network, string filePath)
        {
            var sb = new StringBuilder();
            var ci = CultureInfo.InvariantCulture;

            sb.AppendLine("[TITLE]");
            sb.AppendLine(network.Title);
            sb.AppendLine();

            sb.AppendLine("[JUNCTIONS]");
            sb.AppendLine(";ID\tElev\tDemand\tPattern");
            foreach (var n in network.Nodes)
            {
                if (n.Kind == NodeKind.Junction)
                    sb.AppendLine(string.Format(ci, " {0}\t{1:F3}\t{2:F4}\t{3}\t;", n.Id, n.Elevation, n.BaseDemand, n.Pattern));
            }
            sb.AppendLine();

            sb.AppendLine("[RESERVOIRS]");
            sb.AppendLine(";ID\tHead\tPattern");
            foreach (var n in network.Nodes)
            {
                if (n.Kind == NodeKind.Reservoir)
                    sb.AppendLine(string.Format(ci, " {0}\t{1:F3}\t{2}\t;", n.Id, n.Head > 0 ? n.Head : n.Elevation, n.Pattern));
            }
            sb.AppendLine();

            sb.AppendLine("[TANKS]");
            sb.AppendLine(";ID\tElevation\tInitLevel\tMinLevel\tMaxLevel\tDiameter\tMinVol\tVolCurve");
            foreach (var n in network.Nodes)
            {
                if (n.Kind == NodeKind.Tank)
                    sb.AppendLine(string.Format(ci, " {0}\t{1:F3}\t{2:F3}\t{3:F3}\t{4:F3}\t{5:F3}\t0\t;",
                        n.Id, n.Elevation, n.InitLevel, n.MinLevel, n.MaxLevel, n.Diameter));
            }
            sb.AppendLine();

            sb.AppendLine("[PIPES]");
            sb.AppendLine(";ID\tNode1\tNode2\tLength\tDiameter\tRoughness\tMinorLoss\tStatus");
            foreach (var l in network.Links)
            {
                if (l.Kind == LinkKind.Pipe)
                    sb.AppendLine(string.Format(ci, " {0}\t{1}\t{2}\t{3:F2}\t{4:F2}\t{5:F2}\t{6:F2}\t{7}\t;",
                        l.Id, l.FromNode, l.ToNode, Math.Max(0.1, l.Length), l.Diameter, l.Roughness, l.MinorLoss, l.Status));
            }
            sb.AppendLine();

            sb.AppendLine("[PUMPS]");
            sb.AppendLine(";ID\tNode1\tNode2\tParameters");
            foreach (var l in network.Links)
            {
                if (l.Kind == LinkKind.Pump)
                    sb.AppendLine(string.Format(ci, " {0}\t{1}\t{2}\t{3}\t;", l.Id, l.FromNode, l.ToNode, l.PumpParameters));
            }
            sb.AppendLine();

            sb.AppendLine("[VALVES]");
            sb.AppendLine(";ID\tNode1\tNode2\tDiameter\tType\tSetting\tMinorLoss");
            foreach (var l in network.Links)
            {
                if (l.Kind == LinkKind.Valve)
                    sb.AppendLine(string.Format(ci, " {0}\t{1}\t{2}\t{3:F2}\t{4}\t{5:F3}\t{6:F2}\t;",
                        l.Id, l.FromNode, l.ToNode, l.Diameter, l.ValveType, l.Setting, l.MinorLoss));
            }
            sb.AppendLine();

            sb.AppendLine("[QUALITY]");
            foreach (var n in network.Nodes)
            {
                sb.AppendLine(string.Format(ci, " {0}\t{1:F3}", n.Id, n.InitQuality));
            }
            sb.AppendLine();

            sb.AppendLine("[TIMES]");
            sb.AppendLine($" Duration\t{network.Options.DurationHours}:00");
            sb.AppendLine($" Hydraulic Timestep\t{network.Options.HydraulicTimestepMinutes / 60}:{network.Options.HydraulicTimestepMinutes % 60:D2}");
            sb.AppendLine(" Report Timestep\t1:00");
            sb.AppendLine();

            sb.AppendLine("[OPTIONS]");
            sb.AppendLine($" Units\t{network.Options.Units}");
            sb.AppendLine($" Headloss\t{network.Options.Headloss}");
            sb.AppendLine(string.Format(ci, " Demand Multiplier\t{0:F3}", network.Options.DemandMultiplier));
            sb.AppendLine($" Quality\t{network.Options.Quality}");
            sb.AppendLine();

            sb.AppendLine("[COORDINATES]");
            foreach (var n in network.Nodes)
            {
                sb.AppendLine(string.Format(ci, " {0}\t{1:F4}\t{2:F4}", n.Id, n.X, n.Y));
            }
            sb.AppendLine();
            sb.AppendLine("[END]");

            File.WriteAllText(filePath, sb.ToString(), Encoding.UTF8);
            return filePath;
        }

        public SimulationOutput RunSimulation(string inpFilePath)
        {
            var output = new SimulationOutput();
            IntPtr ph = IntPtr.Zero;
            string rptFile = Path.Combine(Path.GetTempPath(), $"epanet_cad_{Guid.NewGuid():N}.rpt");

            try
            {
                if (EpanetNative.EN_getversion(out int ver) == 0)
                    output.EngineVersion = $"{ver / 10000}.{(ver % 10000) / 100}.{ver % 100}";

                CheckError(EpanetNative.EN_createproject(out ph));
                CheckError(EpanetNative.EN_open(ph, inpFilePath, rptFile, string.Empty));
                CheckError(EpanetNative.EN_solveH(ph));

                EpanetNative.EN_getcount(ph, EpanetNative.EN_NODECOUNT, out int nodeCount);
                EpanetNative.EN_getcount(ph, EpanetNative.EN_LINKCOUNT, out int linkCount);
                EpanetNative.EN_gettimeparam(ph, EpanetNative.EN_REPORTSTEP, out int reportStep);
                if (reportStep <= 0) reportStep = 3600;

                CheckError(EpanetNative.EN_openQ(ph));
                CheckError(EpanetNative.EN_initQ(ph, EpanetNative.EN_NOSAVE));

                int t, tStep;
                int lastRecorded = -1;
                do
                {
                    CheckError(EpanetNative.EN_runQ(ph, out t));
                    if (lastRecorded < 0 || (t % reportStep == 0 && t != lastRecorded))
                    {
                        lastRecorded = t;
                        var step = new TimestepResult { TimeSeconds = t };

                        for (int i = 1; i <= nodeCount; i++)
                        {
                            var idBuf = new StringBuilder(64);
                            EpanetNative.EN_getnodeid(ph, i, idBuf);
                            EpanetNative.EN_getnodevalue(ph, i, EpanetNative.EN_DEMAND, out double dem);
                            EpanetNative.EN_getnodevalue(ph, i, EpanetNative.EN_HEAD, out double head);
                            EpanetNative.EN_getnodevalue(ph, i, EpanetNative.EN_PRESSURE, out double pres);
                            EpanetNative.EN_getnodevalue(ph, i, EpanetNative.EN_QUALITY, out double qual);
                            step.Nodes[idBuf.ToString()] = new NodeStepResult
                            {
                                Id = idBuf.ToString(),
                                Demand = dem,
                                Head = head,
                                Pressure = pres,
                                Quality = qual
                            };
                        }

                        for (int i = 1; i <= linkCount; i++)
                        {
                            var idBuf = new StringBuilder(64);
                            EpanetNative.EN_getlinkid(ph, i, idBuf);
                            EpanetNative.EN_getlinkvalue(ph, i, EpanetNative.EN_FLOW, out double flow);
                            EpanetNative.EN_getlinkvalue(ph, i, EpanetNative.EN_VELOCITY, out double vel);
                            EpanetNative.EN_getlinkvalue(ph, i, EpanetNative.EN_HEADLOSS, out double hloss);
                            EpanetNative.EN_getlinkvalue(ph, i, EpanetNative.EN_STATUS, out double status);
                            EpanetNative.EN_getlinkvalue(ph, i, EpanetNative.EN_LINKQUAL, out double qual);
                            step.Links[idBuf.ToString()] = new LinkStepResult
                            {
                                Id = idBuf.ToString(),
                                Flow = flow,
                                Velocity = vel,
                                Headloss = hloss,
                                Status = (int)Math.Round(status),
                                Quality = qual
                            };
                        }

                        output.Timesteps.Add(step);
                    }
                    CheckError(EpanetNative.EN_nextQ(ph, out tStep));
                } while (tStep > 0);

                EpanetNative.EN_closeQ(ph);
                output.Success = true;
                output.Message = $"EPANET {output.EngineVersion}: {output.Timesteps.Count} timesteps solved.";
            }
            catch (Exception ex)
            {
                output.Success = false;
                output.Message = ex.Message;
            }
            finally
            {
                if (ph != IntPtr.Zero)
                {
                    EpanetNative.EN_close(ph);
                    EpanetNative.EN_deleteproject(ph);
                }
                if (File.Exists(rptFile))
                {
                    try { File.Delete(rptFile); } catch { }
                }
            }

            return output;
        }

        public void ExportResultsCsv(TimestepResult step, string csvPath)
        {
            var sb = new StringBuilder();
            var ci = CultureInfo.InvariantCulture;
            sb.AppendLine("Category,ID,Demand_or_Flow,Head_or_Velocity,Pressure_or_Headloss,Quality");
            foreach (var n in step.Nodes.Values)
                sb.AppendLine(string.Format(ci, "NODE,{0},{1:F3},{2:F3},{3:F3},{4:F3}", n.Id, n.Demand, n.Head, n.Pressure, n.Quality));
            foreach (var l in step.Links.Values)
                sb.AppendLine(string.Format(ci, "LINK,{0},{1:F3},{2:F3},{3:F3},{4:F3}", l.Id, l.Flow, l.Velocity, l.Headloss, l.Quality));
            File.WriteAllText(csvPath, sb.ToString(), Encoding.UTF8);
        }

        private static void CheckError(int code)
        {
            if (code >= 100)
                throw new InvalidOperationException($"EPANET Error {code}: {EpanetNative.GetErrorMessage(code)}");
        }
    }
}
