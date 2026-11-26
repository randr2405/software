import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Run = { id: number; period_start: string; period_end: string; finalised_at: string | null };
type Pay = {
  employee_number: string;
  beneficiary_name: string;
  bank_name: string | null;
  account_number: string | null;
  branch_code: string | null;
  account_type: string | null;
  amount: number;
  reference: string; warning: string | null;
  problem: string | null;
};
type LogRow = { id: number; pay_run_id: number; generated_at: string; payments: number; total: number };

const money = (v: number) => "R " + Number(v).toFixed(2);
const mask = (v: string | null) => (v ? "****" + v.slice(-4) : "-");

function csvText(v: string | null) {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export default function Payments() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [open, setOpen] = useState<Run | null>(null);
  const [rows, setRows] = useState<Pay[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadLog() {
    const { data } = await supabase
      .from("payment_file_log")
      .select("id, pay_run_id, generated_at, payments, total")
      .order("generated_at", { ascending: false })
      .limit(20);
    setLog((data ?? []) as LogRow[]);
  }

  useEffect(() => {
    supabase
      .from("pay_runs")
      .select("id, period_start, period_end, finalised_at")
      .eq("status", "finalised")
      .order("period_end", { ascending: false })
      .then(({ data, error }) => {
        if (error) setMsg(error.message);
        setRuns((data ?? []) as Run[]);
      });
    loadLog();
  }, []);

  async function prepare(run: Run) {
    setMsg("");
    setBusy(true);
    const { data, error } = await supabase.rpc("payment_file", { run_id: run.id });
    setBusy(false);
    if (error) return setMsg(error.message);
    setOpen(run);
    setRows((data ?? []) as Pay[]);
  }

  const problems = rows.filter((r) => r.problem);
  const total = rows.reduce((t, r) => t + Number(r.amount), 0);

  async function download() {
    if (!open || problems.length > 0) return; if (rows.some((r) => r.warning) && !window.confirm("Some bank details changed after this run was finalised. Check the change log, then continue?")) return;
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("log_payment_file", { run_id: open.id });
    setBusy(false);
    if (error) return setMsg(error.message);

    const lines = ["Beneficiary name,Bank,Account number,Branch code,Account type,Amount,Reference"];
    rows.forEach((r) =>
      lines.push(
        [
          csvText(r.beneficiary_name),
          csvText(r.bank_name),
          csvText(r.account_number),
          csvText(r.branch_code),
          csvText(r.account_type),
          Number(r.amount).toFixed(2),
          csvText(r.reference),
        ].join(",")
      )
    );
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "salary_payments_" + open.period_end + ".csv";
    a.click();
    loadLog();
  }

  const runName = (id: number) => {
    const r = runs.find((x) => x.id === id);
    return r ? r.period_start + " to " + r.period_end : "run " + id;
  };

  return (
    <div>
      <h2>Bank payment files</h2>
      <p style={{ maxWidth: 560 }}>
        This makes a CSV of net pay for a finalised run. SiteRoll does not pay anyone: the file must be
        uploaded and authorised in the firm&apos;s online banking. The layout may need adjusting to the
        bank&apos;s own import format.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      {runs.length === 0 && <p>No finalised pay runs yet.</p>}
      {runs.map((r) => (
        <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <b>{r.period_start} to {r.period_end}</b>
          <div style={{ marginTop: 6 }}>
            <button onClick={() => prepare(r)} disabled={busy}>Prepare payment file</button>
          </div>
        </div>
      ))}

      {open && (
        <div style={{ marginTop: 20 }}>
          <h3>Payments for {open.period_start} to {open.period_end}</h3>
          {rows.length === 0 && <p>No payments: nobody in this run has a positive net pay.</p>}
          {rows.map((r) => (
            <div key={r.employee_number} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
              {r.employee_number} {r.beneficiary_name}: <b>{money(r.amount)}</b> to {r.bank_name ?? "no bank"}{" "}
              {mask(r.account_number)}
              {r.problem && <span style={{ color: "crimson" }}> ({r.problem})</span>}{r.warning && <span style={{ color: "#b45309" }}> ({r.warning})</span>}
            </div>
          ))}
          {rows.length > 0 && (
            <p>
              <b>{rows.length} payments, total {money(total)}</b>
            </p>
          )}
          {problems.length > 0 && (
            <p style={{ color: "crimson" }}>
              {problems.length} employee(s) have incomplete bank details. Fix these before the file can be downloaded.
            </p>
          )}
          <button onClick={download} disabled={busy || rows.length === 0 || problems.length > 0}>
            Download CSV
          </button>
        </div>
      )}

      <h3 style={{ marginTop: 28 }}>File history</h3>
      {log.length === 0 && <p>No files produced yet.</p>}
      {log.map((l) => (
        <div key={l.id}>
          {new Date(l.generated_at).toLocaleString()}: {runName(l.pay_run_id)}, {l.payments} payments, {money(l.total)}
        </div>
      ))}
    </div>
  );
}

