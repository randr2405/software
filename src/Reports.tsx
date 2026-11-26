import { useState } from "react";
import { supabase } from "./lib/supabase";

type PayRow = {
  tax_period: string;
  department: string;
  staff: number;
  gross: number;
  paye: number;
  uif_employee: number;
  uif_employer: number;
  sdl: number;
  other_deductions: number;
  net: number;
  employer_cost: number;
};
type LeaveRow = {
  employee_number: string;
  employee_name: string;
  leave_type: string;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number;
  daily_rate: number | null;
  liability: number | null;
};
type JobRow = {
  job_code: string;
  job_name: string;
  employee_number: string;
  employee_name: string;
  approved_hours: number;
  waiting_hours: number;
  hourly_cost: number | null;
  cost: number | null;
};

const iso = (d: Date) => d.toLocaleDateString("en-CA");
const money = (v: number | null) => (v == null ? "-" : "R " + Number(v).toFixed(2));
const n2 = (v: number | null) => (v == null ? "" : Number(v).toFixed(2));
const hrs = (v: number) => Number(v).toFixed(2).replace(/\.?0+$/, "");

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

const card = { border: "1px solid #ccc", borderRadius: 6, padding: 12, marginBottom: 24 } as const;

function PayrollReport() {
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), 0, 1)));
  const [to, setTo] = useState(iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  const [rows, setRows] = useState<PayRow[]>([]);
  const [msg, setMsg] = useState("");
  const [ran, setRan] = useState(false);

  async function run() {
    setMsg("");
    const { data, error } = await supabase.rpc("report_payroll_summary", { p_start: from, p_end: to });
    if (error) return setMsg(error.message);
    setRows((data ?? []) as PayRow[]);
    setRan(true);
  }

  const sum = (f: (r: PayRow) => number) => rows.reduce((s, r) => s + Number(f(r)), 0);

  function download() {
    const out = ["Month,Department,Staff,Gross,PAYE,UIF employee,UIF employer,SDL,Other deductions,Net pay,Employer cost"];
    rows.forEach((r) =>
      out.push(
        [
          r.tax_period.slice(0, 7),
          t(r.department),
          r.staff,
          n2(r.gross),
          n2(r.paye),
          n2(r.uif_employee),
          n2(r.uif_employer),
          n2(r.sdl),
          n2(r.other_deductions),
          n2(r.net),
          n2(r.employer_cost),
        ].join(",")
      )
    );
    save("payroll_summary_" + from + "_to_" + to + ".csv", out.join("\r\n") + "\r\n");
  }

  return (
    <div style={card}>
      <h2>Payroll summary</h2>
      <p>From finalised pay runs. Employer cost is gross pay plus employer UIF, SDL and other employer contributions.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={run}>Run report</button>
        {rows.length > 0 && <button onClick={download}>Download CSV</button>}
      </div>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ran && rows.length === 0 && !msg && <p>No finalised payroll in that period.</p>}
      {rows.map((r) => (
        <div key={r.tax_period + r.department} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
          <b>{r.tax_period.slice(0, 7)}</b> | {r.department} | {r.staff} staff | gross {money(r.gross)} | PAYE {money(r.paye)} | UIF{" "}
          {money(Number(r.uif_employee) + Number(r.uif_employer))} | SDL {money(r.sdl)} | net {money(r.net)} |{" "}
          <b>employer cost {money(r.employer_cost)}</b>
        </div>
      ))}
      {rows.length > 0 && (
        <p>
          <b>Totals</b>: gross {money(sum((r) => r.gross))} | PAYE {money(sum((r) => r.paye))} | net {money(sum((r) => r.net))} | employer cost{" "}
          {money(sum((r) => r.employer_cost))}
        </p>
      )}
    </div>
  );
}

function LeaveReport() {
  const [rows, setRows] = useState<LeaveRow[]>([]);
  const [msg, setMsg] = useState("");
  const [ran, setRan] = useState(false);

  async function run() {
    setMsg("");
    const { data, error } = await supabase.rpc("report_leave_balances");
    if (error) return setMsg(error.message);
    setRows((data ?? []) as LeaveRow[]);
    setRan(true);
  }

  const liability = rows.reduce((s, r) => s + Number(r.liability ?? 0), 0);
  const noRate = rows.filter((r) => r.liability == null && Number(r.remaining) > 0 && r.daily_rate == null).length;

  function download() {
    const out = ["Employee number,Employee,Leave type,Entitlement,Used,Waiting for approval,Remaining,Daily rate,Liability"];
    rows.forEach((r) =>
      out.push(
        [
          t(r.employee_number),
          t(r.employee_name),
          t(r.leave_type),
          n2(r.entitlement),
          n2(r.used),
          n2(r.pending),
          n2(r.remaining),
          n2(r.daily_rate),
          n2(r.liability),
        ].join(",")
      )
    );
    save("leave_balances.csv", out.join("\r\n") + "\r\n");
  }

  const groups: Record<string, LeaveRow[]> = {};
  rows.forEach((r) => {
    const k = r.employee_number + " " + r.employee_name;
    (groups[k] = groups[k] ?? []).push(r);
  });

  return (
    <div style={card}>
      <h2>Leave balances and liability</h2>
      <p>
        Balances for every active employee in their current leave cycle. The liability is an estimate of the value of unused
        leave that is paid out when someone leaves (annual leave). The daily rate is monthly salary x 12 / 260 for salaried
        staff. The firm should confirm the method.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={run}>Run report</button>
        {rows.length > 0 && <button onClick={download}>Download CSV</button>}
      </div>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ran && rows.length === 0 && !msg && <p>No active employees.</p>}
      {Object.entries(groups).map(([who, list]) => (
        <div key={who} style={{ borderBottom: "1px solid #ddd", padding: "6px 0" }}>
          <b>{who}</b>
          {list.map((r) => (
            <div key={r.leave_type}>
              {r.leave_type}: {hrs(r.remaining)} left of {hrs(r.entitlement)} (taken {hrs(r.used)}, waiting {hrs(r.pending)})
              {r.liability != null && <span> | liability {money(r.liability)}</span>}
            </div>
          ))}
        </div>
      ))}
      {rows.length > 0 && (
        <p>
          <b>Total leave liability: {money(liability)}</b>
        </p>
      )}
      {noRate > 0 && (
        <p style={{ color: "#b45309" }}>
          {noRate} balance(s) have no value because the employee has no pay details yet (Payroll setup).
        </p>
      )}
    </div>
  );
}

function JobCostReport() {
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  const [rows, setRows] = useState<JobRow[]>([]);
  const [msg, setMsg] = useState("");
  const [ran, setRan] = useState(false);

  async function run() {
    setMsg("");
    const { data, error } = await supabase.rpc("report_job_costs", { p_start: from, p_end: to });
    if (error) return setMsg(error.message);
    setRows((data ?? []) as JobRow[]);
    setRan(true);
  }

  const jobs: Record<string, { name: string; hours: number; waiting: number; cost: number; rows: JobRow[] }> = {};
  rows.forEach((r) => {
    const j = (jobs[r.job_code] = jobs[r.job_code] ?? { name: r.job_name, hours: 0, waiting: 0, cost: 0, rows: [] });
    j.hours += Number(r.approved_hours);
    j.waiting += Number(r.waiting_hours);
    j.cost += Number(r.cost ?? 0);
    j.rows.push(r);
  });
  const totalCost = rows.reduce((s, r) => s + Number(r.cost ?? 0), 0);
  const totalHours = rows.reduce((s, r) => s + Number(r.approved_hours), 0);
  const missing = rows.filter((r) => r.hourly_cost == null && Number(r.approved_hours) > 0).length;

  function download() {
    const out = ["Job code,Job,Employee number,Employee,Approved hours,Hours waiting approval,Cost per hour,Cost"];
    rows.forEach((r) =>
      out.push(
        [
          t(r.job_code),
          t(r.job_name),
          t(r.employee_number),
          t(r.employee_name),
          n2(r.approved_hours),
          n2(r.waiting_hours),
          n2(r.hourly_cost),
          n2(r.cost),
        ].join(",")
      )
    );
    save("job_costs_" + from + "_to_" + to + ".csv", out.join("\r\n") + "\r\n");
  }

  return (
    <div style={card}>
      <h2>Labour cost per job</h2>
      <p>
        Approved hours multiplied by each person&apos;s cost per hour (hourly rate, or monthly salary x 12 / 52 / ordinary
        hours per week). It uses today&apos;s pay rate and excludes employer UIF, SDL and benefits.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={run}>Run report</button>
        {rows.length > 0 && <button onClick={download}>Download CSV</button>}
      </div>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ran && rows.length === 0 && !msg && <p>No hours logged in that period.</p>}
      {Object.entries(jobs).map(([code, j]) => (
        <div key={code} style={{ borderBottom: "1px solid #ddd", padding: "6px 0" }}>
          <b>{code} - {j.name}</b>: {hrs(j.hours)} approved hours, cost {money(j.cost)}
          {j.waiting > 0 && <span> ({hrs(j.waiting)} hours still waiting for approval)</span>}
          {j.rows.map((r) => (
            <div key={r.employee_number} style={{ marginLeft: 16 }}>
              {r.employee_name}: {hrs(r.approved_hours)} h at {money(r.hourly_cost)} = {money(r.cost)}
            </div>
          ))}
        </div>
      ))}
      {rows.length > 0 && (
        <p>
          <b>Total: {hrs(totalHours)} approved hours, cost {money(totalCost)}</b>
        </p>
      )}
      {missing > 0 && (
        <p style={{ color: "#b45309" }}>
          {missing} person(s) have approved hours but no pay details (Payroll setup), so their cost is missing.
        </p>
      )}
    </div>
  );
}

export default function Reports() {
  return (
    <div>
      <h2>Reports</h2>
      <p>These reports contain salary information and are only available to HR and admins.</p>
      <PayrollReport />
      <LeaveReport />
      <JobCostReport />
    </div>
  );
}
