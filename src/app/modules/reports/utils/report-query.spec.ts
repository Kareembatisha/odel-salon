import { describe, expect, it } from "vitest";

import { BookingType } from "@modules/bookings/model/booking.model";
import { ExportFormat, ReportPeriod } from "../model/report.model";
import { buildExportParams, buildReportParams } from "./report-query";

describe("buildReportParams", () => {
  it("always sends the period (Today = 0 is a real value) and nothing else for the defaults", () => {
    const p = buildReportParams({ period: ReportPeriod.Today });

    expect(p.keys()).toEqual(["period"]);
    expect(p.get("period")).toBe("0");
  });

  it("sends the branch and the type when set — Regular (0) included", () => {
    const p = buildReportParams({
      period: ReportPeriod.Last7Days,
      branchId: 1,
      type: BookingType.Regular,
    });

    expect(p.get("branchId")).toBe("1");
    expect(p.get("type")).toBe("0");
  });

  it("sends from / to only for a custom period", () => {
    const custom = buildReportParams({
      period: ReportPeriod.Custom,
      from: "2026-10-01",
      to: "2026-10-18",
    });
    expect(custom.get("from")).toBe("2026-10-01");
    expect(custom.get("to")).toBe("2026-10-18");

    const other = buildReportParams({
      period: ReportPeriod.Last30Days,
      from: "2026-10-01",
      to: "2026-10-18",
    });
    expect(other.has("from")).toBe(false);
    expect(other.has("to")).toBe(false);
  });
});

describe("buildExportParams", () => {
  it("adds the format (Excel = 0 is a real value)", () => {
    const p = buildExportParams({ period: ReportPeriod.Last30Days, format: ExportFormat.Excel });

    expect(p.get("format")).toBe("0");
    expect(p.has("barberBranchId")).toBe(false);
  });

  it("sends the barber table's branch only when there is one", () => {
    const p = buildExportParams({
      period: ReportPeriod.Last30Days,
      format: ExportFormat.Pdf,
      branchId: 3,
      barberBranchId: 1,
    });

    expect(p.get("format")).toBe("1");
    expect(p.get("branchId")).toBe("3");
    expect(p.get("barberBranchId")).toBe("1");
  });
});
