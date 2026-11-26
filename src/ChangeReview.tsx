import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Row = {
  changed_at: string;
  kind: string;
  employee_number: string | null;
  employee_name: string | null;
  changed_by: string;
  detail: string;
};

const WATCH = ["Bank details", "Pay change", "ID or tax number", "Payroll setting"];

export default function ChangeReview() {
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase.rpc("changes_since_last_payroll").then(({ data, error }) => {
      if (error) setMsg(error.message);
      setRows((data ?? []) as Row[]);
      setLoaded(true);
    });
  }, []);

  const counts: Record<string, number> = {};
  rows.forEach((r) => {
    counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  });

  return (
    <div>
      <h2>Change review</h2>
      <p style={{ maxWidth: 620 }}>
        Everything that changed since the last finalised pay run. Read this before finalising the next one. Pay, bank, ID and
        setting changes are highlighted because they are the ones fraud and mistakes usually come from. Anything you do not
        recognise should be checked with the person named before payroll is finalised.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {loaded && rows.length === 0 && !msg && <p>No changes since the last finalised pay run.</p>}
      {rows.length > 0 && (
        <p>
          {Object.entries(counts)
            .map(([k, n]) => n + " x " + k)
            .join(" | ")}
        </p>
      )}
      {rows.map((r, i) => (
        <div
          key={i}
          style={{
            borderBottom: "1px solid #ddd",
            padding: "6px 0",
            background: WATCH.includes(r.kind) ? "#fff8e1" : "transparent",
          }}
        >
          <b>{r.kind}</b>
          {r.employee_number && (
            <>
              {" "}| {r.employee_number} {r.employee_name}
            </>
          )}
          <br />
          {r.detail}
          <br />
          <small>
            {new Date(r.changed_at).toLocaleString()} by {r.changed_by}
          </small>
        </div>
      ))}
    </div>
  );
}
