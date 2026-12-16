import { BarberReportRow, ReportData } from "../model/report.model";

// ============================================================
// The mock files
// ============================================================

/** What both mock files say, one line each (English, for the mock only). */
export function reportLines(report: ReportData, barbers: BarberReportRow[]): string[] {
  const s = report.summary;
  return [
    "Odel Salon - Report (mock file)",
    `Period: ${report.period.from} to ${report.period.to}`,
    "",
    "SUMMARY",
    `Revenue: EGP ${s.revenue}`,
    `Bookings: ${s.bookingsCount} (completed ${s.completedCount}, cancelled ${s.cancelledCount}, no-show ${s.noShowCount})`,
    `Missed rate: ${s.missedRate ?? "-"} %`,
    `No-show fees: EGP ${s.penaltiesTotal}`,
    `Points used: ${s.pointsUsed} (EGP ${s.pointsDiscount})`,
    `Average rating: ${s.averageRating ?? "-"} (${s.reviewsCount} reviews)`,
    "",
    "BY BOOKING TYPE",
    ...report.bookingTypes.map((t) => `Type ${t.type}: ${t.count} (${t.percent} %)`),
    "",
    "BY PAYMENT METHOD",
    ...report.paymentMethods.map(
      (m) => `Method ${m.method}: EGP ${m.revenue}, ${m.bookingsCount} bookings (${m.percent} %)`,
    ),
    "",
    "MOST BOOKED",
    ...report.mostBooked.map((m) => `${m.nameEn}: ${m.count}`),
    "",
    "BRANCHES",
    ...report.branches.map((b) => `${b.nameEn}: EGP ${b.revenue}, ${b.bookingsCount} bookings`),
    "",
    "BARBERS",
    ...barbers.map((b) => `${b.fullName}: ${b.completedSessions} sessions, EGP ${b.revenue}`),
  ];
}

/** The sections of the report as CSV (the mock's stand-in for the Excel workbook). */
export function reportCsv(report: ReportData, barbers: BarberReportRow[]): string {
  const table = (
    title: string,
    header: string[],
    rows: Array<Array<string | number | null>>,
  ): string[] => [
    title,
    header.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
    "",
  ];

  return [
    ...table("Summary", ["Metric", "Value"], Object.entries(report.summary)),
    ...table(
      "Revenue",
      ["Date", "Revenue", "Closed"],
      report.revenue.bars.map((b) => [b.date, b.revenue, b.isClosed ? "yes" : "no"]),
    ),
    ...table(
      "By booking type",
      ["Type", "Count", "Percent"],
      report.bookingTypes.map((t) => [t.type, t.count, t.percent]),
    ),
    ...table(
      "By payment method",
      ["Method", "Revenue", "Bookings", "Percent"],
      report.paymentMethods.map((m) => [m.method, m.revenue, m.bookingsCount, m.percent]),
    ),
    ...table(
      "Most booked",
      ["Name", "Count"],
      report.mostBooked.map((m) => [m.nameEn, m.count]),
    ),
    ...table(
      "Barber performance",
      ["Barber", "Sessions", "Revenue", "Rating", "Reviews", "No-shows", "Home visits"],
      barbers.map((b) => [
        b.fullName,
        b.completedSessions,
        b.revenue,
        b.averageRating,
        b.reviewsCount,
        b.noShows,
        b.homeVisits,
      ]),
    ),
    ...table(
      "Branch comparison",
      ["Branch", "Revenue", "Bookings", "Missed rate", "Rating"],
      report.branches.map((b) => [
        b.nameEn,
        b.revenue,
        b.bookingsCount,
        b.missedRate,
        b.averageRating,
      ]),
    ),
  ].join("\r\n");
}

/** A one-page PDF with the lines as plain text (Helvetica; anything outside ASCII becomes "?"). */
export function buildPdf(lines: string[]): string {
  const esc = (t: string): string => t.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1");
  const text = lines
    .slice(0, 52)
    .map((l, i) => `BT /F1 10 Tf 40 ${800 - i * 14} Td (${esc(l)}) Tj ET`)
    .join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

export const csvCell = (v: string | number | null): string => {
  const text = v === null ? "" : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
