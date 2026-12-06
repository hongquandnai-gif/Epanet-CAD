using System;
using System.Runtime.InteropServices;
using System.Text;

namespace EpanetAutoCAD.Native
{
    /// <summary>
    /// Thread-safe P/Invoke wrapper for OWA-EPANET 2.3 (epanet2.dll) using EN_Project handle API.
    /// Built directly against include/epanet2_2.h and include/epanet2_enums.h.
    /// </summary>
    public static class EpanetNative
    {
        public const string DllName = "epanet2.dll";

        // Node properties (EN_NodeProperty)
        public const int EN_ELEVATION = 0;
        public const int EN_BASEDEMAND = 1;
        public const int EN_PATTERN = 2;
        public const int EN_INITQUAL = 4;
        public const int EN_TANKLEVEL = 8;
        public const int EN_DEMAND = 9;
        public const int EN_HEAD = 10;
        public const int EN_PRESSURE = 11;
        public const int EN_QUALITY = 12;
        public const int EN_TANKDIAM = 17;
        public const int EN_MINLEVEL = 20;
        public const int EN_MAXLEVEL = 21;

        // Link properties (EN_LinkProperty)
        public const int EN_DIAMETER = 0;
        public const int EN_LENGTH = 1;
        public const int EN_ROUGHNESS = 2;
        public const int EN_MINORLOSS = 3;
        public const int EN_INITSTATUS = 4;
        public const int EN_INITSETTING = 5;
        public const int EN_FLOW = 8;
        public const int EN_VELOCITY = 9;
        public const int EN_HEADLOSS = 10;
        public const int EN_STATUS = 11;
        public const int EN_SETTING = 12;
        public const int EN_ENERGY = 13;
        public const int EN_LINKQUAL = 14;

        // Count codes (EN_CountType)
        public const int EN_NODECOUNT = 0;
        public const int EN_TANKCOUNT = 1;
        public const int EN_LINKCOUNT = 2;
        public const int EN_PATCOUNT = 3;
        public const int EN_CURVECOUNT = 4;

        // Node types (EN_NodeType)
        public const int EN_JUNCTION = 0;
        public const int EN_RESERVOIR = 1;
        public const int EN_TANK = 2;

        // Link types (EN_LinkType)
        public const int EN_CVPIPE = 0;
        public const int EN_PIPE = 1;
        public const int EN_PUMP = 2;
        public const int EN_PRV = 3;
        public const int EN_PSV = 4;
        public const int EN_PBV = 5;
        public const int EN_FCV = 6;
        public const int EN_TCV = 7;
        public const int EN_GPV = 8;

        // Time parameters (EN_TimeParameter)
        public const int EN_DURATION = 0;
        public const int EN_HYDSTEP = 1;
        public const int EN_REPORTSTEP = 5;

        // Init flags
        public const int EN_NOSAVE = 0;
        public const int EN_SAVE = 1;
        public const int EN_SAVE_AND_INIT = 11;

        // Project lifecycle
        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_getversion(out int version);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_createproject(out IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_deleteproject(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_open(IntPtr ph, string inpFile, string rptFile, string outFile);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_close(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_saveinpfile(IntPtr ph, string filename);

        // Hydraulics & Water Quality
        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_solveH(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_openH(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_initH(IntPtr ph, int initFlag);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_runH(IntPtr ph, out int currentTime);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_nextH(IntPtr ph, out int tStep);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_closeH(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_openQ(IntPtr ph);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_initQ(IntPtr ph, int saveFlag);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_runQ(IntPtr ph, out int currentTime);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_nextQ(IntPtr ph, out int tStep);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_closeQ(IntPtr ph);

        // Inspection & Queries
        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getcount(IntPtr ph, int code, out int count);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getflowunits(IntPtr ph, out int units);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_gettimeparam(IntPtr ph, int param, out int value);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_getnodeid(IntPtr ph, int index, StringBuilder id);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getnodetype(IntPtr ph, int index, out int nodeType);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getnodevalue(IntPtr ph, int index, int property, out double value);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getcoord(IntPtr ph, int index, out double x, out double y);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_getlinkid(IntPtr ph, int index, StringBuilder id);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getlinktype(IntPtr ph, int index, out int linkType);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getlinknodes(IntPtr ph, int index, out int node1, out int node2);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall)]
        public static extern int EN_getlinkvalue(IntPtr ph, int index, int property, out double value);

        [DllImport(DllName, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Ansi)]
        public static extern int EN_geterror(int errCode, StringBuilder errMsg, int maxLen);

        public static string GetErrorMessage(int errCode)
        {
            var sb = new StringBuilder(256);
            EN_geterror(errCode, sb, sb.Capacity);
            return sb.ToString();
        }
    }
}
