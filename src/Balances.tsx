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
    <div style={{ marginBottom: 20 }}>
      <h2>My leave balances</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      <div className="tiles">
        {rows.map((r) => {
          const pct =
            Number(r.entitlement) > 0
              ? Math.min(100, Math.round((Number(r.used) / Number(r.entitlement)) * 100))
              : 0;
          return (
            <div key={r.leave_type_id} className="tile">
              <div className="tile-name">{r.leave_type}</div>
              <div className="tile-num">
                {n(r.remaining)} <span>days available</span>
              </div>
              <div className="bar"><span style={{ width: pct + "%" }} /></div>
              <small>
                Built up so far {n(r.entitlement)}
                {Number(r.entitlement) !== Number(r.cycle_total) && <> of {n(r.cycle_total)} for the cycle</>}
              </small>
              <small>Taken {n(r.used)} | Waiting for approval {n(r.pending)}</small>
              <small>Cycle: {r.cycle_start} to {r.cycle_end}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}
