import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Emp = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  start_date: string;
  is_active: boolean;
  end_date: string | null;
  end_reason: string | null;
};
type Prev = { leave_type: string; days: number; daily_rate: number; amount: number };

const REASONS: [string, string][] = [
  ["resigned", "Resigned"],
  ["dismissed", "Dismissed"],
  ["retrenched", "Retrenched"],
  ["contract_ended", "Contract ended"],
  ["retired", "Retired"],
  ["deceased", "Deceased"],
  ["other", "Other"],
];

const money = (v: number) => "R " + Number(v).toFixed(2);
const days = (v: number) => Number(v).toFixed(2).replace(/\.?0+$/, "");

export default function Leavers() {
  const [list, setList] = useState<Emp[]>([]);
  const [sel, setSel] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("resigned");
  const [prev, setPrev] = useState<Prev[]>([]);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name, start_date, is_active, end_date, end_reason")
      .order("employee_number");
    if (error) setMsg(error.message);
    setList((data ?? []) as Emp[]);
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!sel || !endDate) {
      setPrev([]);
      return;
    }
    supabase.rpc("leaver_preview", { emp_id: Number(sel), p_end: endDate }).then(({ data, error }) => {
      if (error) setMsg(error.message);
      else setPrev((data ?? []) as Prev[]);
    });
  }, [sel, endDate]);

  const cur = list.find((x) => x.id === Number(sel));

  function pick(id: string) {
    setSel(id);
    setMsg("");
    setOk("");
    const e = list.find((x) => x.id === Number(id));
    setEndDate(e?.end_date ?? "");
    setReason(e?.end_reason ?? "resigned");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    if (!cur) return;
    if (endDate < cur.start_date) return setMsg("The last day cannot be before the start date.");
    const { error } = await supabase
      .from("employees")
      .update({ end_date: endDate, end_reason: reason })
      .eq("id", cur.id);
    if (error) return setMsg(error.message);
    setOk("Saved. Run the final payroll, finalise it, pay the employee, and only then untick Active under Edit staff.");
    load();
  }

  async function clear() {
    setMsg("");
    setOk("");
    if (!cur) return;
    if (!window.confirm("Remove the last day for this employee?")) return;
    const { error } = await supabase.from("employees").update({ end_date: null, end_reason: null }).eq("id", cur.id);
    if (error) return setMsg(error.message);
    setEndDate("");
    setOk("The last day was removed.");
    load();
  }

  const total = prev.reduce((s, r) => s + Number(r.amount), 0);
  const leavers = list.filter((x) => x.end_date);

  return (
    <div>
      <h2>Leavers</h2>
      <p style={{ maxWidth: 580 }}>
        Set the last day of employment. The next payroll run pays salary up to that day and pays out unused leave. Their
        login is not removed until you untick Active under Edit staff, so do that after the final payslip is finalised and paid.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose an employee...</option>
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
            {x.end_date ? " (leaves " + x.end_date + ")" : ""}
          </option>
        ))}
      </select>

      {cur && (
        <form onSubmit={save} style={{ display: "grid", gap: 10, maxWidth: 420 }}>
          <label>
            Last day of employment <input type="date" value={endDate} min={cur.start_date} onChange={(e) => setEndDate(e.target.value)} required />
          </label>
          <select value={reason} onChange={(e) => setReason(e.target.value)} style={{ padding: 8 }}>
            {REASONS.map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>

          {endDate && (
            <div style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10 }}>
              <b>Leave pay-out preview</b>
              {prev.length === 0 && <div>No unused leave to pay out (or no pay details set up yet).</div>}
              {prev.map((r) => (
                <div key={r.leave_type}>
                  {r.leave_type}: {days(r.days)} days at {money(r.daily_rate)} = {money(r.amount)}
                </div>
              ))}
              {prev.length > 0 && <div><b>Total: {money(total)}</b></div>}
            </div>
          )}

          <button type="submit" style={{ padding: 10 }}>Save last day</button>
          {cur.end_date && <button type="button" onClick={clear}>Remove the last day</button>}
          {ok && <p style={{ color: "green" }}>{ok}</p>}
        </form>
      )}

      <h3 style={{ marginTop: 28 }}>Leavers</h3>
      {leavers.length === 0 && <p>No one has a last day recorded.</p>}
      {leavers.map((x) => (
        <div key={x.id} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
          {x.employee_number} {x.first_name} {x.last_name}: last day {x.end_date} ({(x.end_reason ?? "").replace("_", " ")}){" "}
          {x.is_active ? "| still active" : "| inactive"}
        </div>
      ))}
    </div>
  );
}
