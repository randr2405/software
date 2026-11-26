import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Run = {
  id: number;
  period_start: string;
  period_end: string;
  status: string;
  finalised_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
};

export default function Corrections({ isAdmin }: { isAdmin: boolean }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("pay_runs")
      .select("id, period_start, period_end, status, finalised_at, voided_at, void_reason")
      .in("status", ["finalised", "voided"])
      .order("period_start", { ascending: false });
    if (error) setMsg(error.message);
    setRuns((data ?? []) as Run[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function voidRun(r: Run) {
    setMsg("");
    setOk("");
    const reason = window.prompt("Why is this pay run being voided?");
    if (!reason || !reason.trim()) return;
    if (!window.confirm("Void the pay run for " + r.period_start + " to " + r.period_end + "? Employees will no longer see these payslips.")) return;
    const { error } = await supabase.rpc("void_pay_run", { run_id: r.id, reason: reason.trim() });
    if (error) return setMsg(error.message);
    setOk("The pay run was voided. You can now create a new draft run for the same period.");
    load();
  }

  return (
    <div>
      <h2>Corrections</h2>
      <p style={{ maxWidth: 600 }}>
        <b>Mistake found before anyone was paid or SARS was told:</b> an admin can void the finalised run, then create and
        calculate a fresh draft for the same period. This is not allowed once a payment file was produced or the EMP201
        was recorded as submitted or paid.
      </p>
      <p style={{ maxWidth: 600 }}>
        <b>Mistake found after that:</b> never change the old month. Add a one-off correction in the next payroll run:
        under Pay items, assign &quot;Correction: additional pay&quot; or &quot;Correction: deduction&quot; to the employee with a start and end date
        inside that month. The firm decides how corrections are reported to SARS.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}
      {runs.length === 0 && <p>No finalised pay runs yet.</p>}
      {runs.map((r) => (
        <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8, opacity: r.status === "voided" ? 0.6 : 1 }}>
          <b>{r.period_start} to {r.period_end}</b> ({r.status})
          {r.finalised_at && <> | finalised {new Date(r.finalised_at).toLocaleString()}</>}
          {r.status === "voided" && (
            <>
              <br />
              Voided {r.voided_at ? new Date(r.voided_at).toLocaleString() : ""}: {r.void_reason}
            </>
          )}
          {r.status === "finalised" && isAdmin && (
            <div style={{ marginTop: 6 }}>
              <button onClick={() => voidRun(r)}>Void this run</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
