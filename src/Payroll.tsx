import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { money, printPayslip } from "./PayslipView";
import type { SlipData } from "./PayslipView";

type Param = { code: string; value: number; description: string };
type Run = {
  id: number;
  period_start: string;
  period_end: string;
  status: string;
  calculated_at: string | null;
  finalised_at: string | null;
};
type Slip = SlipData & {
  taxable_income: number;
  employees: { employee_number: string; first_name: string; last_name: string } | null;
};

const iso = (d: Date) => d.toLocaleDateString("en-CA");

function Parameters({ isAdmin }: { isAdmin: boolean }) {
  const [params, setParams] = useState<Param[]>([]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("payroll_parameters")
      .select("code, value, description")
      .order("code")
      .then(({ data, error }) => {
        if (error) return setMsg(error.message);
        const rows = (data ?? []) as Param[];
        setParams(rows);
        const v: Record<string, string> = {};
        rows.forEach((r) => (v[r.code] = String(r.value)));
        setVals(v);
      });
  }, []);

  async function save() {
    setMsg("");
    setOk("");
    for (const p of params) {
      const raw = (vals[p.code] ?? "").trim();
      const n = Number(raw);
      if (raw === "" || Number.isNaN(n)) return setMsg("Check the value for " + p.code);
      if (n !== Number(p.value)) {
        const { error } = await supabase.from("payroll_parameters").update({ value: n }).eq("code", p.code);
        if (error) return setMsg(error.message);
      }
    }
    setParams(params.map((p) => ({ ...p, value: Number(vals[p.code]) })));
    setOk("Saved.");
  }

  return (
    <details style={{ marginBottom: 24 }}>
      <summary><b>Payroll rates and rules</b> (the accounting firm should confirm these)</summary>
      {!isAdmin && <p>Only an admin can change these.</p>}
      <div style={{ display: "grid", gap: 8, marginTop: 8, maxWidth: 520 }}>
        {params.map((p) => (
          <label key={p.code} style={{ display: "grid", gap: 2 }}>
            <span>{p.description}</span>
            <input
              value={vals[p.code] ?? ""}
              disabled={!isAdmin}
              onChange={(e) => setVals({ ...vals, [p.code]: e.target.value })}
              style={{ padding: 6 }}
            />
          </label>
        ))}
        {isAdmin && <button onClick={save} style={{ padding: 8 }}>Save rates</button>}
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
        {ok && <p style={{ color: "green" }}>{ok}</p>}
      </div>
    </details>
  );
}

export default function Payroll({ isAdmin }: { isAdmin: boolean }) {
  const now = new Date();
  const [start, setStart] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [end, setEnd] = useState(iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  const [runs, setRuns] = useState<Run[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadRuns() {
    const { data, error } = await supabase
      .from("pay_runs")
      .select("id, period_start, period_end, status, calculated_at, finalised_at")
      .order("period_start", { ascending: false });
    if (error) setMsg(error.message);
    setRuns((data ?? []) as Run[]);
  }

  async function loadSlips(id: number) {
    const { data, error } = await supabase
      .from("payslips")
      .select(
        "id, gross, taxable_income, uif_employee, uif_employer, sdl, other_deductions, employer_contributions, paye, net, snapshot, employees(employee_number, first_name, last_name), payslip_lines(id, code, name, kind, detail, amount)"
      )
      .eq("pay_run_id", id)
      .order("id");
    if (error) setMsg(error.message);
    setSlips((data ?? []) as unknown as Slip[]);
  }

  useEffect(() => {
    loadRuns();
  }, []);

  async function create() {
    setMsg("");
    const { error } = await supabase.from("pay_runs").insert({ period_start: start, period_end: end });
    if (error) return setMsg(error.message);
    loadRuns();
  }

  async function calculate(id: number) {
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("calculate_payroll", { run_id: id });
    setBusy(false);
    if (error) return setMsg(error.message);
    setOpen(id);
    loadRuns();
    loadSlips(id);
  }

  async function finalise(id: number) {
    setMsg("");
    const ok = window.confirm(
      "Finalise this pay run? Employees will be able to see their payslips, and the run can no longer be changed or deleted."
    );
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.rpc("finalise_pay_run", { run_id: id });
    setBusy(false);
    if (error) return setMsg(error.message);
    loadRuns();
    if (open === id) loadSlips(id);
  }

  async function remove(id: number) {
    setMsg("");
    const { error } = await supabase.from("pay_runs").delete().eq("id", id);
    if (error) setMsg(error.message);
    if (open === id) {
      setOpen(null);
      setSlips([]);
    }
    loadRuns();
  }

  function show(id: number) {
    setOpen(id);
    loadSlips(id);
  }

  const openRun = runs.find((r) => r.id === open);
  const sum = (f: (s: Slip) => number) => slips.reduce((t, s) => t + Number(f(s)), 0);

  return (
    <div>
      <h2>Payroll runs</h2>
      <p style={{ background: "#fff3cd", color: "#664d03", padding: 10, borderRadius: 6 }}>
        <b>Check before use.</b> The accounting firm must check these figures against their own payroll before anyone is paid.
      </p>

      <Parameters isAdmin={isAdmin} />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label>From <input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label>To <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <button onClick={create}>Create draft run</button>
      </div>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      <h3 style={{ marginTop: 24 }}>Runs</h3>
      {runs.length === 0 && <p>No pay runs yet.</p>}
      {runs.map((r) => (
        <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <b>{r.period_start} to {r.period_end}</b> ({r.status})
          <br />
          {r.finalised_at
            ? "Finalised " + new Date(r.finalised_at).toLocaleString()
            : r.calculated_at
            ? "Last calculated " + new Date(r.calculated_at).toLocaleString()
            : "Not calculated yet"}
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            {r.status === "draft" && (
              <button onClick={() => calculate(r.id)} disabled={busy}>
                {r.calculated_at ? "Recalculate" : "Calculate"}
              </button>
            )}
            {r.calculated_at && <button onClick={() => show(r.id)}>View payslips</button>}
            {r.status === "draft" && r.calculated_at && isAdmin && (
              <button onClick={() => finalise(r.id)} disabled={busy}>Finalise</button>
            )}
            {r.status === "draft" && <button onClick={() => remove(r.id)}>Delete draft</button>}
          </div>
        </div>
      ))}

      {open !== null && (
        <div style={{ marginTop: 24 }}>
          <h3>Payslips {openRun ? "(" + openRun.status + ")" : ""}</h3>
          {slips.length === 0 && (
            <p>No payslips. Only active employees with employment details (Payroll setup) are included.</p>
          )}
          {slips.map((s) => (
            <div key={s.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
              <b>{s.employees?.first_name} {s.employees?.last_name}</b> ({s.employees?.employee_number})
              <br />
              Gross {money(s.gross)} | UIF {money(s.uif_employee)} | Other deductions {money(s.other_deductions)} | PAYE {money(s.paye)}
              <br />
              <b>Net pay: {money(s.net)}</b>
              {Number(s.net) < 0 && <span style={{ color: "crimson" }}> Deductions are higher than pay. Please check.</span>}
              <details style={{ marginTop: 6 }}>
                <summary>Payslip lines</summary>
                {s.payslip_lines.map((l) => (
                  <div key={l.id}>
                    {l.name}{l.detail ? " (" + l.detail + ")" : ""} [{l.kind.replace("_", " ")}]: {money(l.amount)}
                  </div>
                ))}
                <div>Taxable income before PAYE: {money(s.taxable_income)}</div>
              </details>
              {s.snapshot && (
                <div style={{ marginTop: 6 }}>
                  <button onClick={() => printPayslip(s)}>View / print / save as PDF</button>
                </div>
              )}
            </div>
          ))}
          {slips.length > 0 && (
            <div style={{ borderTop: "2px solid #333", paddingTop: 8 }}>
              <b>Totals</b>: Gross {money(sum((s) => s.gross))} | UIF employee {money(sum((s) => s.uif_employee))} | UIF employer {money(sum((s) => s.uif_employer))} | SDL {money(sum((s) => s.sdl))} | PAYE {money(sum((s) => s.paye))} | Net pay {money(sum((s) => s.net))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
