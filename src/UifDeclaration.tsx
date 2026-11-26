import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Row = {
  employee_number: string;
  surname: string;
  initials: string;
  id_number: string | null;
  appointed_on: string | null;
  terminated_on: string | null;
  end_reason: string | null;
  hours_worked: number | null;
  gross_taxable: number;
  uif_base: number;
  uif_total: number;
};
type Company = { company_name: string; uif_reference: string | null };

// Only the codes confirmed so far. The firm must check the rest against the official UI-19 form.
const REASON_CODES: Record<string, string> = { resigned: "6", retrenched: "11" };

const money = (v: number) => "R " + Number(v).toFixed(2);
const n2 = (v: number | null) => (v == null ? "" : Number(v).toFixed(2));

function t(v: string | null) {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export default function UifDeclaration() {
  const [months, setMonths] = useState<string[]>([]);
  const [month, setMonth] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [co, setCo] = useState<Company | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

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
    supabase
      .from("company_settings")
      .select("company_name, uif_reference")
      .eq("id", 1)
      .single()
      .then(({ data }) => setCo((data ?? null) as Company | null));
  }, []);

  async function pick(m: string) {
    setMonth(m);
    setMsg("");
    setRows([]);
    if (!m) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("uif_declaration", { p_month: m + "-01" });
    setBusy(false);
    if (error) return setMsg(error.message);
    setRows((data ?? []) as Row[]);
  }

  const noId = rows.filter((r) => !r.id_number);
  const noUif = rows.filter((r) => Number(r.uif_total) === 0 && Number(r.gross_taxable) > 0);
  const unmapped = rows.filter((r) => r.terminated_on && !REASON_CODES[r.end_reason ?? ""]);
  const total = rows.reduce((s, r) => s + Number(r.uif_total), 0);

  function download() {
    const out = [
      "UIF reference,Surname,Initials,ID number,Appointed on,Terminated on,Termination reason code,Hours worked,Gross taxable remuneration,Remuneration subject to UIF,UIF contribution (employee + employer),Non-contribution reason",
    ];
    rows.forEach((r) =>
      out.push(
        [
          t(co?.uif_reference ?? ""),
          t(r.surname),
          t(r.initials),
          t(r.id_number),
          r.appointed_on ?? "",
          r.terminated_on ?? "",
          t(r.terminated_on ? REASON_CODES[r.end_reason ?? ""] ?? "" : ""),
          n2(r.hours_worked),
          n2(r.gross_taxable),
          n2(r.uif_base),
          n2(r.uif_total),
          "",
        ].join(",")
      )
    );
    const blob = new Blob([out.join("\r\n") + "\r\n"], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "UIF_declaration_" + month + ".csv";
    a.click();
  }

  return (
    <div>
      <h2>UIF monthly declaration (UI-19 data)</h2>
      <p style={{ maxWidth: 620 }}>
        This lists the figures the monthly UIF declaration asks for. It is <b>not</b> an upload file. The firm copies it into
        the official UI-19 template or uFiling, whichever they use. The declaration is due by the 7th of the following
        month, even when the UIF contributions are paid through SARS.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}

      <select value={month} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose a month...</option>
        {months.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      {months.length === 0 && <p>No finalised pay runs yet.</p>}
      {busy && <p>Preparing...</p>}

      {month && !busy && (
        <div>
          <p>
            <b>{co?.company_name || "Company name not set"}</b> | UIF reference {co?.uif_reference || "not set"} | {rows.length} employee(s) | total
            contributions <b>{money(total)}</b>
          </p>
          {rows.map((r) => (
            <div key={r.employee_number} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
              {r.employee_number} {r.surname} {r.initials} | ID {r.id_number ?? "MISSING"} | taxable {money(r.gross_taxable)} | subject to UIF{" "}
              {money(r.uif_base)} | UIF {money(r.uif_total)}
              {r.hours_worked != null && <> | {Number(r.hours_worked)} hours</>}
              {r.appointed_on && <> | appointed {r.appointed_on}</>}
              {r.terminated_on && (
                <> | left {r.terminated_on} ({(r.end_reason ?? "").replace("_", " ")}, code {REASON_CODES[r.end_reason ?? ""] ?? "to be checked"})</>
              )}
            </div>
          ))}

          {noId.length > 0 && (
            <p style={{ color: "crimson" }}>
              {noId.length} employee(s) have no ID number: {noId.map((r) => r.employee_number).join(", ")}. The declaration needs an identity
              number or a passport number.
            </p>
          )}
          {noUif.length > 0 && (
            <p style={{ color: "#b45309" }}>
              {noUif.length} employee(s) had pay but no UIF: {noUif.map((r) => r.employee_number).join(", ")}. The declaration needs a
              non-contribution reason code for them (for example, working fewer than 24 hours a month). The firm should supply it.
            </p>
          )}
          {unmapped.length > 0 && (
            <p style={{ color: "#b45309" }}>
              {unmapped.length} leaver(s) have a termination reason that needs a code from the official form:{" "}
              {unmapped.map((r) => r.employee_number).join(", ")}. Only resigned (6) and retrenched (11) are filled in.
            </p>
          )}
          <p style={{ maxWidth: 620 }}>
            Hours worked is filled in for hourly employees only, from approved time entries. Remuneration subject to UIF is capped at the
            monthly UIF ceiling. The firm should confirm both against the form&apos;s instructions.
          </p>

          {rows.length > 0 && <button onClick={download}>Download CSV</button>}
        </div>
      )}
    </div>
  );
}
