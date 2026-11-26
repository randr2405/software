import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { money, printPayslip } from "./PayslipView";
import type { SlipData } from "./PayslipView";

export default function MyPayslips({ meId }: { meId: number }) {
  const [rows, setRows] = useState<SlipData[]>([]);
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase
      .from("payslips")
      .select(
        "id, gross, uif_employee, uif_employer, sdl, other_deductions, employer_contributions, paye, net, snapshot, payslip_lines(id, code, name, kind, detail, amount)"
      )
      .eq("employee_id", meId)
      .not("snapshot", "is", null)
      .order("id", { ascending: false })
      .then(({ data, error }) => {
        if (error) setMsg(error.message);
        setRows((data ?? []) as unknown as SlipData[]);
        setLoaded(true);
      });
  }, [meId]);

  return (
    <div>
      <h2>My payslips</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {loaded && rows.length === 0 && <p>No payslips yet.</p>}
      {rows.map((s) => (
        <div key={s.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <b>{s.snapshot?.period_start} to {s.snapshot?.period_end}</b>
          <br />
          Gross {money(s.gross)} | Deductions {money(Number(s.uif_employee) + Number(s.other_deductions) + Number(s.paye))} |{" "}
          <b>Net {money(s.net)}</b>
          <div style={{ marginTop: 6 }}>
            <button onClick={() => printPayslip(s)}>View / print / save as PDF</button>
          </div>
        </div>
      ))}
    </div>
  );
}
