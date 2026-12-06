using System.Collections.Generic;

namespace EpanetAutoCAD.Models
{
    public enum NodeKind { Junction, Reservoir, Tank }
    public enum LinkKind { Pipe, Pump, Valve }

    public enum ThematicMetric
    {
        Pressure,
        Head,
        Velocity,
        Flow,
        Headloss,
        Quality
    }

    public class NetworkNode
    {
        public string Id { get; set; } = string.Empty;
        public NodeKind Kind { get; set; } = NodeKind.Junction;
        public double X { get; set; }
        public double Y { get; set; }
        public double Elevation { get; set; }
        public double BaseDemand { get; set; }
        public double Head { get; set; }
        public double InitLevel { get; set; } = 10;
        public double MinLevel { get; set; } = 0;
        public double MaxLevel { get; set; } = 20;
        public double Diameter { get; set; } = 15;
        public double InitQuality { get; set; } = 0.5;
        public string Pattern { get; set; } = string.Empty;
        public string AutoCadHandle { get; set; } = string.Empty;
    }

    public class NetworkLink
    {
        public string Id { get; set; } = string.Empty;
        public LinkKind Kind { get; set; } = LinkKind.Pipe;
        public string FromNode { get; set; } = string.Empty;
        public string ToNode { get; set; } = string.Empty;
        public double Length { get; set; } = 100;
        public double Diameter { get; set; } = 200;
        public double Roughness { get; set; } = 110;
        public double MinorLoss { get; set; } = 0;
        public string Status { get; set; } = "Open";
        public string ValveType { get; set; } = "PRV";
        public double Setting { get; set; } = 0;
        public string PumpParameters { get; set; } = "POWER 15";
        public List<(double X, double Y)> Vertices { get; set; } = new();
        public string AutoCadHandle { get; set; } = string.Empty;
    }

    public class SimulationOptions
    {
        public string Units { get; set; } = "LPS";
        public string Headloss { get; set; } = "H-W";
        public int DurationHours { get; set; } = 24;
        public int HydraulicTimestepMinutes { get; set; } = 60;
        public double DemandMultiplier { get; set; } = 1.0;
        public string Quality { get; set; } = "Chlorine mg/L";
    }

    public class EpanetNetwork
    {
        public string Title { get; set; } = "AutoCAD Hydraulic Network";
        public List<NetworkNode> Nodes { get; set; } = new();
        public List<NetworkLink> Links { get; set; } = new();
        public SimulationOptions Options { get; set; } = new();
    }

    public class NodeStepResult
    {
        public string Id { get; set; } = string.Empty;
        public double Demand { get; set; }
        public double Head { get; set; }
        public double Pressure { get; set; }
        public double Quality { get; set; }
    }

    public class LinkStepResult
    {
        public string Id { get; set; } = string.Empty;
        public double Flow { get; set; }
        public double Velocity { get; set; }
        public double Headloss { get; set; }
        public int Status { get; set; }
        public double Quality { get; set; }
    }

    public class TimestepResult
    {
        public int TimeSeconds { get; set; }
        public Dictionary<string, NodeStepResult> Nodes { get; set; } = new();
        public Dictionary<string, LinkStepResult> Links { get; set; } = new();
    }

    public class SimulationOutput
    {
        public bool Success { get; set; }
        public string Message { get; set; } = string.Empty;
        public string EngineVersion { get; set; } = "2.3";
        public string FlowUnits { get; set; } = "LPS";
        public List<TimestepResult> Timesteps { get; set; } = new();
    }
}
