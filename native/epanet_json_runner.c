/*
 * native/epanet_json_runner.c
 * Native CLI wrapper around OWA-EPANET 2.3 C API (epanet2_2.h)
 * Runs hydraulic + water quality extended period simulation and outputs JSON to stdout.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "epanet2_2.h"

static void print_json_string(const char *s) {
    putchar('"');
    if (s) {
        for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
            switch (*p) {
                case '"':  fputs("\\\"", stdout); break;
                case '\\': fputs("\\\\", stdout); break;
                case '\b': fputs("\\b", stdout); break;
                case '\f': fputs("\\f", stdout); break;
                case '\n': fputs("\\n", stdout); break;
                case '\r': fputs("\\r", stdout); break;
                case '\t': fputs("\\t", stdout); break;
                default:
                    if (*p < 0x20) {
                        printf("\\u%04x", *p);
                    } else {
                        putchar(*p);
                    }
            }
        }
    }
    putchar('"');
}

static void print_num(double v) {
    if (isnan(v) || isinf(v)) {
        fputs("0", stdout);
    } else {
        printf("%.4f", v);
    }
}

static const char *flow_units_name(int code) {
    switch (code) {
        case EN_CFS:  return "CFS";
        case EN_GPM:  return "GPM";
        case EN_MGD:  return "MGD";
        case EN_IMGD: return "IMGD";
        case EN_AFD:  return "AFD";
        case EN_LPS:  return "LPS";
        case EN_LPM:  return "LPM";
        case EN_MLD:  return "MLD";
        case EN_CMH:  return "CMH";
        case EN_CMD:  return "CMD";
        case EN_CMS:  return "CMS";
        default:      return "LPS";
    }
}

static const char *node_type_name(int code) {
    switch (code) {
        case EN_JUNCTION:  return "JUNCTION";
        case EN_RESERVOIR: return "RESERVOIR";
        case EN_TANK:      return "TANK";
        default:           return "JUNCTION";
    }
}

static const char *link_type_name(int code) {
    switch (code) {
        case EN_CVPIPE: return "CVPIPE";
        case EN_PIPE:   return "PIPE";
        case EN_PUMP:   return "PUMP";
        case EN_PRV:    return "PRV";
        case EN_PSV:    return "PSV";
        case EN_PBV:    return "PBV";
        case EN_FCV:    return "FCV";
        case EN_TCV:    return "TCV";
        case EN_GPV:    return "GPV";
        case EN_PCV:    return "PCV";
        default:        return "PIPE";
    }
}

static const char *qual_type_name(int code) {
    switch (code) {
        case EN_NONE:  return "NONE";
        case EN_CHEM:  return "CHEM";
        case EN_AGE:   return "AGE";
        case EN_TRACE: return "TRACE";
        default:       return "NONE";
    }
}

int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "Usage: %s <input.inp> [report.rpt]\n", argv[0]);
        return 1;
    }

    const char *inpFile = argv[1];
    const char *rptFile = (argc >= 3) ? argv[2] : "/tmp/epanet_run.rpt";

    EN_Project ph = NULL;
    int err = 0;
    int version = 0;
    char errmsg[256] = "";

    EN_getversion(&version);
    err = EN_createproject(&ph);
    if (err != 0) {
        EN_geterror(err, errmsg, 255);
        printf("{\"ok\":false,\"errorCode\":%d,\"error\":", err);
        print_json_string(errmsg);
        printf("}\n");
        return 0;
    }

    err = EN_open(ph, inpFile, rptFile, "");
    if (err >= 100) {
        EN_geterror(err, errmsg, 255);
        EN_deleteproject(ph);
        printf("{\"ok\":false,\"errorCode\":%d,\"error\":", err);
        print_json_string(errmsg);
        printf("}\n");
        return 0;
    }

    int nodeCount = 0, linkCount = 0, flowUnits = EN_LPS, qualType = EN_NONE, traceNode = 0;
    long duration = 0, hydStep = 3600, reportStep = 3600;
    char chemName[64] = "", chemUnits[64] = "";

    EN_getcount(ph, EN_NODECOUNT, &nodeCount);
    EN_getcount(ph, EN_LINKCOUNT, &linkCount);
    EN_getflowunits(ph, &flowUnits);
    EN_getqualinfo(ph, &qualType, chemName, chemUnits, &traceNode);
    EN_gettimeparam(ph, EN_DURATION, &duration);
    EN_gettimeparam(ph, EN_HYDSTEP, &hydStep);
    EN_gettimeparam(ph, EN_REPORTSTEP, &reportStep);

    int warnCode = 0;
    char warnMsg[256] = "";

    err = EN_solveH(ph);
    if (err >= 100) {
        EN_geterror(err, errmsg, 255);
        EN_deleteproject(ph);
        printf("{\"ok\":false,\"errorCode\":%d,\"error\":", err);
        print_json_string(errmsg);
        printf("}\n");
        return 0;
    } else if (err > 0) {
        warnCode = err;
        EN_geterror(err, warnMsg, 255);
    }

    double iterations = 0, relError = 0, maxHeadErr = 0, maxFlowChg = 0;
    EN_getstatistic(ph, EN_ITERATIONS, &iterations);
    EN_getstatistic(ph, EN_RELATIVEERROR, &relError);
    EN_getstatistic(ph, EN_MAXHEADERROR, &maxHeadErr);
    EN_getstatistic(ph, EN_MAXFLOWCHANGE, &maxFlowChg);

    int isMetric = (flowUnits >= EN_LPS) ? 1 : 0;

    printf("{\"ok\":true");
    printf(",\"version\":\"%d.%d.%d\"", version / 10000, (version % 10000) / 100, version % 100);
    printf(",\"flowUnits\":"); print_json_string(flow_units_name(flowUnits));
    printf(",\"isMetric\":%s", isMetric ? "true" : "false");
    printf(",\"pressureUnits\":"); print_json_string(isMetric ? "m" : "psi");
    printf(",\"headUnits\":"); print_json_string(isMetric ? "m" : "ft");
    printf(",\"velocityUnits\":"); print_json_string(isMetric ? "m/s" : "ft/s");
    printf(",\"headlossUnits\":"); print_json_string(isMetric ? "m/km" : "ft/kft");
    printf(",\"qualType\":"); print_json_string(qual_type_name(qualType));
    printf(",\"chemName\":"); print_json_string(chemName);
    printf(",\"chemUnits\":"); print_json_string(chemUnits);
    printf(",\"duration\":%ld,\"hydStep\":%ld,\"reportStep\":%ld", duration, hydStep, reportStep);
    printf(",\"warningCode\":%d,\"warning\":", warnCode); print_json_string(warnMsg);
    printf(",\"stats\":{\"iterations\":%.0f,\"relativeError\":%.6f,\"maxHeadError\":%.6f,\"maxFlowChange\":%.6f}",
           iterations, relError, maxHeadErr, maxFlowChg);

    // Emit timesteps by stepping through Q (which loads saved H + computes Q)
    printf(",\"timesteps\":[");

    err = EN_openQ(ph);
    if (err < 100) {
        EN_initQ(ph, EN_NOSAVE);
        long t = 0, tstep = 0;
        int stepIdx = 0;
        long lastRecorded = -1;
        long sampleStep = (reportStep > 0) ? reportStep : ((hydStep > 0) ? hydStep : 3600);

        do {
            int rerr = EN_runQ(ph, &t);
            if (rerr >= 100) break;

            int shouldRecord = (stepIdx == 0) || (t == duration) || (t % sampleStep == 0 && t != lastRecorded) || (duration == 0);
            if (shouldRecord && stepIdx < 200) {
                if (stepIdx > 0) putchar(',');
                lastRecorded = t;
                stepIdx++;

                printf("{\"time\":%ld,\"nodes\":{", t);
                for (int i = 1; i <= nodeCount; i++) {
                    char id[64] = "";
                    int ntype = 0;
                    double demand = 0, head = 0, pressure = 0, quality = 0, elev = 0;
                    EN_getnodeid(ph, i, id);
                    EN_getnodetype(ph, i, &ntype);
                    EN_getnodevalue(ph, i, EN_DEMAND, &demand);
                    EN_getnodevalue(ph, i, EN_HEAD, &head);
                    EN_getnodevalue(ph, i, EN_PRESSURE, &pressure);
                    EN_getnodevalue(ph, i, EN_QUALITY, &quality);
                    EN_getnodevalue(ph, i, EN_ELEVATION, &elev);

                    if (i > 1) putchar(',');
                    print_json_string(id);
                    printf(":{\"type\":"); print_json_string(node_type_name(ntype));
                    printf(",\"demand\":"); print_num(demand);
                    printf(",\"head\":"); print_num(head);
                    printf(",\"pressure\":"); print_num(pressure);
                    printf(",\"quality\":"); print_num(quality);
                    printf(",\"elevation\":"); print_num(elev);
                    if (ntype == EN_TANK) {
                        printf(",\"level\":"); print_num(head - elev);
                    }
                    putchar('}');
                }
                printf("},\"links\":{");
                for (int i = 1; i <= linkCount; i++) {
                    char id[64] = "";
                    int ltype = 0;
                    double flow = 0, velocity = 0, headloss = 0, status = 0, setting = 0, quality = 0, energy = 0;
                    EN_getlinkid(ph, i, id);
                    EN_getlinktype(ph, i, &ltype);
                    EN_getlinkvalue(ph, i, EN_FLOW, &flow);
                    EN_getlinkvalue(ph, i, EN_VELOCITY, &velocity);
                    EN_getlinkvalue(ph, i, EN_HEADLOSS, &headloss);
                    EN_getlinkvalue(ph, i, EN_STATUS, &status);
                    EN_getlinkvalue(ph, i, EN_SETTING, &setting);
                    EN_getlinkvalue(ph, i, EN_LINKQUAL, &quality);
                    EN_getlinkvalue(ph, i, EN_ENERGY, &energy);

                    if (i > 1) putchar(',');
                    print_json_string(id);
                    printf(":{\"type\":"); print_json_string(link_type_name(ltype));
                    printf(",\"flow\":"); print_num(flow);
                    printf(",\"velocity\":"); print_num(velocity);
                    printf(",\"headloss\":"); print_num(headloss);
                    printf(",\"status\":%d", (int)(status + 0.5));
                    printf(",\"setting\":"); print_num(setting);
                    printf(",\"quality\":"); print_num(quality);
                    if (ltype == EN_PUMP) {
                        printf(",\"energy\":"); print_num(energy);
                    }
                    putchar('}');
                }
                printf("}}");
            }
            EN_nextQ(ph, &tstep);
        } while (tstep > 0);
        EN_closeQ(ph);
    }

    printf("]}\n");
    EN_close(ph);
    EN_deleteproject(ph);
    return 0;
}
