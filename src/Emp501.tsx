import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Year = { label: string; starts: string; ends: string };
type Month = {
  tax_period: string;
  paye: number;
  uif: number;
  sdl: number;
  declared: number;
  prn: string | null;
  submitted_on: string | null;
  paid_on: string | null;
  amount_paid: number | null;
};
type Check = { employee_number: string; employee_name: string; missing: string };
type Cert = {
  employee_number: string;
  employee_name: string;
  id_number: string | null;
  tax_number: string | null;
  date_of_birth: string | null;
  start_date: string;
  months_paid: number;
  gross: number;
  bonus: number;
  fringe_benefits: number;
  retirement_deductions: number;
  taxable_income: number;
  paye: number;
  uif_employee: number;
  uif_employer: number;
  sdl: number;
  other_deductions: number;
  net: number;
};

const money = (v: number) => "R " + Number(v).toFixed(2);
const n2 = (v: number) => Number(v).toFixed(2);

function t(v: string | null) {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function save(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

const WINDOWS: Record<string, { interim: string; annual: string }> = {
  "2026/27": {
    interim: "21 September to 31 October 2026 (this one has closed)",
    annual: "1 April to 31 May 2027",
  },
};

function status(m: Month): string {
  const declared = Number(m.declared);
  if (declared === 0 && !m.prn && !m.submitted_on && !m.paid_on) return "No payroll";
  if (declared > 0 && !m.submitted_on) return "Not submitted";
  if (declared > 0 && !m.paid_on) return "Not paid";
  const diff = declared - Number(m.amount_paid ?? 0);
  if (diff > 0.005) return "Short by " + money(diff);
  if (diff < -0.005) return "Overpaid by " + money(-diff);
  return "OK";
}

export default function Emp501({ isAdmin }: { isAdmin: boolean }) {
  const [years, setYears] = useState<Year[]>([]);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<"interim" | "annual">("annual");
  const [months, setMonths] = useState<Month[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [ran, setRan] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("tax_years")
      .select("label, starts, ends")
      .order("starts", { ascending: false })
      .then(({ data, error }) => {
        if (error) setMsg(error.message);
        const ys = (data ?? []) as Year[];
        setYears(ys);
        if (ys.length > 0) setLabel(ys[0].label);
      });
  }, []);

  function period() {
    const y = years.find((x) => x.label === label);
    if (!y) return null;
    const end = kind === "interim" ? y.starts.slice(0, 4) + "-08-31" : y.ends;
    return { start: y.starts, end };
  }

  async function run() {
    const p = period();
    if (!p) return;
    setMsg("");
    setBusy(true);
    setRan(false);
    const m = await supabase.rpc("emp501_months", { p_start: p.start, p_end: p.end });
    if (m.error) {
      setBusy(false);
      return setMsg(m.error.message);
    }
    setMonths((m.data ?? []) as Month[]);
    const c = await supabase.rpc("cert_checks", { p_start: p.start, p_end: p.end });
    if (c.error) setMsg(c.error.message);
    setChecks((c.data ?? []) as Check[]);
    setRan(true);
    setBusy(false);
  }

  function downloadMonths() {
    const p = period();
    if (!p) return;
    const rows = ["Tax period,PAYE,UIF,SDL,Declared total,PRN,Submitted on,Paid on,Amount paid,Status"];
    months.forEach((m) =>
      rows.push(
        [
          m.tax_period.slice(0, 7),
          n2(m.paye),
          n2(m.uif),
          n2(m.sdl),
          n2(m.declared),
          t(m.prn),
          m.submitted_on ?? "",
          m.paid_on ?? "",
          m.amount_paid == null ? "" : n2(m.amount_paid),
          t(status(m)),
        ].join(",")
      )
    );
    save("EMP501_months_" + p.start + "_to_" + p.end + ".csv", rows.join("\r\n") + "\r\n");
  }

  async function downloadCerts() {
    const p = period();
    if (!p) return;
    setMsg("");
    setBusy(true);
    const { data, error } = await supabase.rpc("cert_data", { p_start: p.start, p_end: p.end });
    setBusy(false);
    if (error) return setMsg(error.message);
    const rows = [
      "Employee number,Employee,ID number,Tax number,Date of birth,Start date,Months paid,Gross,Bonus,Fringe benefits,Retirement deductions,Taxable income,PAYE,UIF employee,UIF employer,SDL,Other deductions,Net",
    ];
    ((data ?? []) as Cert[]).forEach((c) =>
      rows.push(
        [
          t(c.employee_number),
          t(c.employee_name),
          t(c.id_number),
          t(c.tax_number),
          c.date_of_birth ?? "",
          c.start_date,
          c.months_paid,
          n2(c.gross),
          n2(c.bonus),
          n2(c.fringe_benefits),
          n2(c.retirement_deductions),
          n2(c.taxable_income),
          n2(c.paye),
          n2(c.uif_employee),
          n2(c.uif_employer),
          n2(c.sdl),
          n2(c.other_deductions),
          n2(c.net),
        ].join(",")
      )
    );
    save("certificate_data_" + p.start + "_to_" + p.end + ".csv", rows.join("\r\n") + "\r\n");
  }

  const p = period();
  const win = WINDOWS[label];
  const sum = (f: (m: Month) => number) => months.reduce((s, m) => s + f(m), 0);
  const declared = sum((m) => Number(m.declared));
  const paid = sum((m) => Number(m.amount_paid ?? 0));
  const incomplete = checks.filter((c) => c.missing !== "");
  const bad = months.filter((m) => !["OK", "No payroll"].includes(status(m)));

  return (
    <div>
      <h2>EMP501 reconciliation</h2>
      <p style={{ maxWidth: 600 }}>
        This checks that what the payslips declared each month matches what was recorded as paid, and that every
        employee has the details SARS needs. It does not create the SARS submission file.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select value={label} onChange={(e) => setLabel(e.target.value)} style={{ padding: 8 }}>
          {years.map((y) => (
            <option key={y.label} value={y.label}>Tax year {y.label}</option>
          ))}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value as "interim" | "annual")} style={{ padding: 8 }}>
          <option value="annual">Annual (March to February)</option>
          <option value="interim">Interim (March to August)</option>
        </select>
        <button onClick={run} disabled={busy || !p}>Run reconciliation</button>
      </div>
      {p && (
        <p>
          Period: {p.start} to {p.end}.{" "}
          {win
            ? "SARS submission window: " + (kind === "interim" ? win.interim : win.annual) + "."
            : "Check the SARS website for this year's submission window."}
        </p>
      )}

      {ran && (
        <div>
          <h3>Month by month</h3>
          {months.map((m) => {
            const s = status(m);
            const colour = s === "OK" ? "green" : s === "No payroll" ? "#666" : "crimson";
            return (
              <div key={m.tax_period} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
                <b>{m.tax_period.slice(0, 7)}</b>: declared {money(m.declared)} (PAYE {money(m.paye)}, UIF {money(m.uif)}, SDL{" "}
                {money(m.sdl)}) | paid {m.amount_paid == null ? "not recorded" : money(m.amount_paid)} |{" "}
                <span style={{ color: colour }}>{s}</span>
              </div>
            );
          })}
          <p>
            <b>Totals</b>: declared {money(declared)}, paid {money(paid)}
            {Math.abs(declared - paid) > 0.005 && (
              <span style={{ color: "crimson" }}> (difference {money(declared - paid)})</span>
            )}
          </p>
          {bad.length > 0 && (
            <p style={{ color: "crimson" }}>
              {bad.length} month(s) need attention before submitting. Record the EMP201 submission and payment on the EMP201 tab.
            </p>
          )}

          <h3>Employee details SARS needs</h3>
          {checks.length === 0 && <p>No employees were paid in this period.</p>}
          {checks.length > 0 && incomplete.length === 0 && (
            <p style={{ color: "green" }}>All {checks.length} employee(s) have a tax number, ID number and date of birth.</p>
          )}
          {incomplete.map((c) => (
            <div key={c.employee_number} style={{ color: "crimson" }}>
              {c.employee_number} {c.employee_name}: missing {c.missing}
            </div>
          ))}
          {incomplete.length > 0 && (
            <p>
              Foreign nationals may have a passport number instead of an ID number. SiteRoll does not store passport numbers
              yet, so tell me if the firm has any.
            </p>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
            <button onClick={downloadMonths}>Download monthly reconciliation CSV</button>
            {isAdmin && (
              <button onClick={downloadCerts} disabled={busy}>Download certificate data CSV (contains ID and tax numbers)</button>
            )}
          </div>
          {!isAdmin && <p>Only an admin can download the certificate data.</p>}
        </div>
      )}
    </div>
  );
}
