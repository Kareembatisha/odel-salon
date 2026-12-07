import { HttpParams } from "@angular/common/http";

import { ReportExportQuery, ReportPeriod, ReportQuery } from "../model/report.model";

/**
 * Builds the query of GET /reports and GET /reports/barbers (branchId, period, from, to, type).
 *
 * `period` is always sent (`0` = Today is a real value). `from` / `to` go only for a Custom period —
 * the API ignores them otherwise. `branchId` / `type` missing = every branch / every type, so no key.
 * `0` (Regular) is a real `type`, so nothing here may test truthiness.
 */
export function buildReportParams(q: ReportQuery): HttpParams {
  let params = new HttpParams().set("period", q.period);

  if (q.branchId !== undefined) params = params.set("branchId", q.branchId);
  if (q.type !== undefined) params = params.set("type", q.type);
  if (q.period === ReportPeriod.Custom) {
    if (q.from) params = params.set("from", q.from);
    if (q.to) params = params.set("to", q.to);
  }
  return params;
}

/** GET /reports/export: the same filters, the file format, and the barber table's branch when it has its own. */
export function buildExportParams(q: ReportExportQuery): HttpParams {
  let params = buildReportParams(q).set("format", q.format);
  if (q.barberBranchId !== undefined) params = params.set("barberBranchId", q.barberBranchId);
  return params;
}
