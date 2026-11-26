import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Bal = {
  leave_type_id: number;
  leave_type: string;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number;
  cycle_start: string;
  cycle_end: string;
  cycle_total: number;
};

export default function Balances({ meId, refreshKey }: { meId: number; refreshKey: number }) {
  const [rows, setRows] = useState<Bal[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase.rpc("leave_balances", { emp_id: meId }).then(({ data, error }) => {
      if (error) setMsg(error.message);
      else setRows(((data ?? []) as Bal[]).filter((r) => Number(r.cycle_total) > 0));
    });
  }, [meId, refreshKey]);

  const n = (v: number) => Number(v).toFixed(2).replace(/\.?0+$/, "");

  return (
    <div style={{ marginBottom: 28 }}>
      <h2>My leave balances</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((r) => (
          <div key={r.leave_type_id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10 }}>
            <b>{r.leave_type}</b>: <b>{n(r.remaining)}</b> days available
            <br />
            Built up so far {n(r.entitlement)}
            {Number(r.entitlement) !== Number(r.cycle_total) && <> of {n(r.cycle_total)} for the cycle</>} | Taken {n(r.used)} | Waiting
            for approval {n(r.pending)}
            <br />
            <small>Current cycle: {r.cycle_start} to {r.cycle_end}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
