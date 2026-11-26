export type Line = {
  id: number;
  code: string;
  name: string;
  kind: string;
  detail: string | null;
  amount: number;
};

export type SlipData = {
  id: number;
  gross: number;
  uif_employee: number;
  uif_employer: number;
  sdl: number;
  other_deductions: number;
  employer_contributions: number;
  paye: number;
  net: number;
  snapshot: Record<string, string | null> | null;
  payslip_lines: Line[];
};

export const money = (v: number) => "R " + Number(v).toFixed(2);

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function printPayslip(s: SlipData) {
  const snap = s.snapshot ?? {};

  const section = (title: string, kind: string) => {
    const lines = s.payslip_lines.filter((l) => l.kind === kind);
    if (lines.length === 0) return "";
    const rows = lines
      .map(
        (l) =>
          `<tr><td>${esc(l.name)}${l.detail ? "<br><small>" + esc(l.detail) + "</small>" : ""}</td><td class="r">${money(l.amount)}</td></tr>`
      )
      .join("");
    return `<h3>${title}</h3><table>${rows}</table>`;
  };

  const totalDeductions = Number(s.uif_employee) + Number(s.other_deductions) + Number(s.paye);

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payslip</title><style>
body{font-family:Arial,sans-serif;max-width:700px;margin:30px auto;color:#111}
table{width:100%;border-collapse:collapse}
td{padding:4px 0;border-bottom:1px solid #ddd;vertical-align:top}
.r{text-align:right;white-space:nowrap}
h1{margin:0}h3{margin:18px 0 4px}
.tot td{font-weight:bold;border-top:2px solid #111;border-bottom:none}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 20px;margin:14px 0}
small{color:#555}
</style></head><body>
<h1>${esc(snap.company_name)}</h1>
<div>${esc(snap.company_address)}</div>
<h2>Payslip: ${esc(snap.period_start)} to ${esc(snap.period_end)}</h2>
<div class="meta">
<div><b>Employee:</b> ${esc(snap.employee_name)}</div>
<div><b>Employee number:</b> ${esc(snap.employee_number)}</div>
<div><b>Job title:</b> ${esc(snap.job_title)}</div>
<div><b>Department:</b> ${esc(snap.department)}</div>
<div><b>Start date:</b> ${esc(snap.start_date)}</div>
</div>
${section("Earnings", "earning")}
${section("Deductions", "deduction")}
${section("Taxable benefits (not paid out)", "fringe_benefit")}
<table style="margin-top:14px">
<tr><td>Gross pay</td><td class="r">${money(s.gross)}</td></tr>
<tr><td>Total deductions</td><td class="r">${money(totalDeductions)}</td></tr>
<tr class="tot"><td>Net pay</td><td class="r">${money(s.net)}</td></tr>
</table>
${section("Employer contributions (not deducted from you)", "company_contribution")}
</body></html>`;

  const w = window.open("", "_blank");
  if (!w) {
    alert("Please allow pop-ups for this site, then try again.");
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
