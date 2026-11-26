import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Summary = {
  runs: number;
  staff: number;
  gross: number;
  paye: number;
  uif_employee: number;
  uif_employer: number;
  uif_total: number;
  sdl: number;
  total_payable: number;
  due_date: string;
  paye_from_lines: number;
};
type EmpLine = {
  employee_number: string;
  employee_name: string;
  gross: number;
  paye: number;
  uif_employee: number;
  uif_employer: number;
  sdl: number;
};
type Filing = {
  tax_period: string;
  prn: string | null;
  submitted_on: string | null;
  paid_on: string | null;
  amount_paid: number | null;
  note: string | null;
};
type Company = {
  company_name: string;
  paye_reference: string | null;
  uif_reference: string | null;
  sdl_reference: string | null;
};

const money = (v: number) => "R " + Number(v).toFixed(2);
const today = () => new Date().toLocaleDateString("en-CA");
const q = (v: string) => '"' + v.replace(/"/g, '""') + '"';

function save(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

export default function Emp201({ isAdmin }: { isAdmin: boolean }) {
  const [months, setMonths] = useState<string[]>([]);
  const [month, setMonth] = useState("");
  const [sum, setSum] = useState<Summary | null>(null);
  const [lines, setLines] = useState<EmpLine[]>([]);
  const [filing, setFiling] = useState<Filing | null>(null);
  const [co, setCo] = useState<Company | null>(null);
  const [prn, setPrn] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [paid, setPaid] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("pay_runs")
      .select("period_end")
      .eq("status", "finalised")
      .then(({ data, error }) => {
        if (error) return setMsg(error.message);
        const set = new Set((data ?? []).map((r: { period_end: string }) => r.period_end.slice(0, 7)));
        setMonths(Array.from(set).sort().reverse());
      });
  }, []);

  async function pick(m: string) {
    setMonth(m);
    setMsg("");
    setOk("");
    setSum(null);
    setLines([]);
    setFiling(null);
    setPrn("");
    setSubmitted("");
    setPaid("");
    setAmount("");
    setNote("");
    if (!m) return;

    const s = await supabase.rpc("emp201_summary", { p_month: m + "-01" });
    if (s.error) return setMsg(s.error.message);
    setSum(((s.data ?? []) as Summary[])[0] ?? null);

    const l = await supabase.rpc("emp201_employees", { p_month: m + "-01" });
    setLines((l.data ?? []) as EmpLine[]);

    const f = await supabase.from("emp201_filings").select("*").eq("tax_period", m + "-01").maybeSingle();
    const fd = f.data as Filing | null;
    setFiling(fd);
    if (fd) {
      setPrn(fd.prn ?? "");
      setSubmitted(fd.submitted_on ?? "");
      setPaid(fd.paid_on ?? "");
      setAmount(fd.amount_paid == null ? "" : String(fd.amount_paid));
      setNote(fd.note ?? "");
    }

    const c = await supabase
      .from("company_settings")
      .select("company_name, paye_reference, uif_reference, sdl_reference")
      .eq("id", 1)
      .single();
    setCo((c.data ?? null) as Company | null);
  }

  async function saveFiling(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    const cleanPrn = prn.replace(/\s/g, "");
    if (cleanPrn && cleanPrn.length !== 19) return setMsg("The payment reference number (PRN) has 19 characters.");
    const { error } = await supabase.from("emp201_filings").upsert({
      tax_period: month + "-01",
      prn: cleanPrn || null,
      submitted_on: submitted || null,
      paid_on: paid || null,
      amount_paid: amount.trim() === "" ? null : Number(amount),
      note: note.trim() || null,
    });
    if (error) return setMsg(error.message);
    setOk("Saved.");
    pick(month);
  }

  function downloadSummary() {
    if (!sum) return;
    const rows = [
      "Item,Amount",
      "PAYE," + Number(sum.paye).toFixed(2),
      "UIF (employee + employer)," + Number(sum.uif_total).toFixed(2),
      "SDL," + Number(sum.sdl).toFixed(2),
      "ETI claimed,0.00",
      "Total payable," + Number(sum.total_payable).toFixed(2),
    ];
    save("EMP201_" + month + "_summary.csv", rows.join("\r\n") + "\r\n");
  }

  function downloadEmployees() {
    const rows = ["Employee number,Employee,Gross,PAYE,UIF employee,UIF employer,SDL"];
    lines.forEach((r) =>
      rows.push(
        [
          q(r.employee_number),
          q(r.employee_name),
          Number(r.gross).toFixed(2),
          Number(r.paye).toFixed(2),
          Number(r.uif_employee).toFixed(2),
          Number(r.uif_employer).toFixed(2),
          Number(r.sdl).toFixed(2),
        ].join(",")
      )
    );
    save("EMP201_" + month + "_per_employee.csv", rows.join("\r\n") + "\r\n");
  }

  const overdue = !!sum && !!filing === false ? sum.due_date < today() : !!sum && !filing?.paid_on && sum.due_date < today();
  const mismatch = !!sum && Number(sum.paye_from_lines).toFixed(2) !== Number(sum.paye).toFixed(2);
  const short = !!sum && !!filing?.amount_paid != null && filing?.amount_paid != null && Number(filing.amount_paid) < Number(sum.total_payable);

  return (
    <div>
      <h2>EMP201 monthly return</h2>
      <p style={{ maxWidth: 580 }}>
        These are the figures to declare on SARS eFiling or e@syFile. SiteRoll does not submit anything to SARS.
        Only finalised pay runs count.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      <select value={month} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose a month...</option>
        {months.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      {months.length === 0 && <p>No finalised pay runs yet.</p>}

      {sum && (
        <div>
          <div style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 12 }}>
            <b>{co?.company_name || "Company name not set"}</b> | PAYE ref {co?.paye_reference || "not set"} | UIF ref{" "}
            {co?.uif_reference || "not set"} | SDL ref {co?.sdl_reference || "not set"}
            <br />
            Tax period: <b>{month}</b> ({sum.runs} pay run(s), {sum.staff} employee(s), gross {money(sum.gross)})
            <br />
            Due: <b>{sum.due_date}</b>
            {overdue && <span style={{ color: "crimson" }}> OVERDUE: late payment carries a 10% penalty plus interest</span>}
          </div>

          <table style={{ borderCollapse: "collapse", marginBottom: 12 }}>
            <tbody>
              <tr><td style={{ padding: "4px 16px 4px 0" }}>PAYE</td><td>{money(sum.paye)}</td></tr>
              <tr>
                <td style={{ padding: "4px 16px 4px 0" }}>UIF (employee {money(sum.uif_employee)} + employer {money(sum.uif_employer)})</td>
                <td>{money(sum.uif_total)}</td>
              </tr>
              <tr><td style={{ padding: "4px 16px 4px 0" }}>SDL</td><td>{money(sum.sdl)}</td></tr>
              <tr><td style={{ padding: "4px 16px 4px 0" }}>ETI claimed (not supported yet)</td><td>R 0.00</td></tr>
              <tr style={{ fontWeight: "bold", borderTop: "2px solid #333" }}>
                <td style={{ padding: "4px 16px 4px 0" }}>Total payable to SARS</td>
                <td>{money(sum.total_payable)}</td>
              </tr>
            </tbody>
          </table>

          {mismatch && (
            <p style={{ color: "crimson" }}>
              Check: PAYE on the payslips ({money(sum.paye)}) does not match the payslip lines ({money(sum.paye_from_lines)}).
              Do not submit until this is understood.
            </p>
          )}
          {Number(sum.sdl) === 0 && (
            <p style={{ color: "#b45309" }}>
              SDL is R 0.00. That is only correct if the annual payroll is under the SDL exemption limit. The firm should confirm.
            </p>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            <button onClick={downloadSummary}>Download summary CSV</button>
            <button onClick={downloadEmployees}>Download per-employee CSV</button>
          </div>

          <h3>Per employee</h3>
          {lines.map((r) => (
            <div key={r.employee_number} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
              {r.employee_number} {r.employee_name}: gross {money(r.gross)}, PAYE {money(r.paye)}, UIF{" "}
              {money(Number(r.uif_employee) + Number(r.uif_employer))}, SDL {money(r.sdl)}
            </div>
          ))}

          <h3 style={{ marginTop: 24 }}>Submission and payment record</h3>
          <p style={{ maxWidth: 560 }}>
            After the firm submits on eFiling, SARS issues the payment reference number (PRN). The payment must use that
            PRN. Record it here so nothing is missed.
          </p>
          <form onSubmit={saveFiling} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
            <input placeholder="Payment reference number (PRN, 19 characters)" value={prn} onChange={(e) => setPrn(e.target.value)} disabled={!isAdmin} style={{ padding: 8 }} />
            <label>Submitted on <input type="date" value={submitted} onChange={(e) => setSubmitted(e.target.value)} disabled={!isAdmin} /></label>
            <label>Paid on <input type="date" value={paid} onChange={(e) => setPaid(e.target.value)} disabled={!isAdmin} /></label>
            <input type="number" step="0.01" min="0" placeholder="Amount paid (R)" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!isAdmin} style={{ padding: 8 }} />
            <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} disabled={!isAdmin} style={{ padding: 8 }} />
            {isAdmin ? (
              <button type="submit" style={{ padding: 10 }}>Save record</button>
            ) : (
              <p>Only an admin can change this record.</p>
            )}
            {short && <p style={{ color: "crimson" }}>The amount paid is less than the total payable. Short payment attracts a penalty.</p>}
            {ok && <p style={{ color: "green" }}>{ok}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
