import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Year = { label: string; starts: string; ends: string };
type Batch = { tax_year: string; through_date: string; status: string; note: string | null };
type EmpRow = { id: number; employee_number: string; first_name: string; last_name: string };
type LeaveType = { id: number; name: string };
type Fm = { paye: string; uif: string; sdl: string; prn: string; submitted: string; paid: string; amount: string };
type MonthRec = { tax_period: string; paye: number; uif: number; sdl: number };
type FilingRec = {
  tax_period: string;
  prn: string | null;
  submitted_on: string | null;
  paid_on: string | null;
  amount_paid: number | null;
};

const YTD_FIELDS: [string, string][] = [
  ["months_paid", "Months paid"],
  ["gross", "Gross pay"],
  ["bonus", "of which bonus"],
  ["fringe_benefits", "Taxable fringe benefits"],
  ["retirement_deductions", "Retirement fund deductions"],
  ["taxable_income", "Taxable income"],
  ["paye", "PAYE"],
  ["uif_employee", "UIF (employee)"],
  ["uif_employer", "UIF (employer)"],
  ["sdl", "SDL"],
  ["other_deductions", "Other deductions"],
  ["net", "Net pay"],
];

const money = (v: number) => "R " + Number(v).toFixed(2);

function monthList(startIso: string, throughIso: string): string[] {
  const out: string[] = [];
  let y = Number(startIso.slice(0, 4));
  let m = Number(startIso.slice(5, 7));
  const ey = Number(throughIso.slice(0, 4));
  const em = Number(throughIso.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(String(y) + "-" + String(m).padStart(2, "0"));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

const emptyFm = (): Fm => ({ paye: "", uif: "", sdl: "", prn: "", submitted: "", paid: "", amount: "" });
const card = { border: "1px solid #ccc", borderRadius: 6, padding: 12, marginBottom: 20 } as const;

function Totals({ year, tick }: { year: string; tick: number }) {
  const [t, setT] = useState<number[] | null>(null);

  useEffect(() => {
    (async () => {
      const y = await supabase
        .from("opening_employee_ytd")
        .select("paye, uif_employee, uif_employer, sdl")
        .eq("tax_year", year);
      const m = await supabase.from("opening_months").select("paye, uif, sdl").eq("tax_year", year);
      const ys = (y.data ?? []) as { paye: number; uif_employee: number; uif_employer: number; sdl: number }[];
      const ms = (m.data ?? []) as { paye: number; uif: number; sdl: number }[];
      const add = (xs: number[]) => xs.reduce((s, v) => s + Number(v), 0);
      setT([
        add(ys.map((r) => r.paye)),
        add(ys.map((r) => Number(r.uif_employee) + Number(r.uif_employer))),
        add(ys.map((r) => r.sdl)),
        add(ms.map((r) => r.paye)),
        add(ms.map((r) => r.uif)),
        add(ms.map((r) => r.sdl)),
        ys.length,
        ms.length,
      ]);
    })();
  }, [year, tick]);

  if (!t) return null;
  const row = (label: string, a: number, b: number) => (
    <div style={{ color: Math.abs(a - b) > 1 ? "crimson" : "green" }}>
      {label}: employees {money(a)} | months {money(b)} {Math.abs(a - b) > 1 ? "(do not agree)" : "(agree)"}
    </div>
  );
  return (
    <div style={card}>
      <b>Check</b> ({t[6]} employee(s), {t[7]} month(s) entered)
      {row("PAYE", t[0], t[3])}
      {row("UIF", t[1], t[4])}
      {row("SDL", t[2], t[5])}
    </div>
  );
}

function MonthsBox({ year, batch, onSaved }: { year: Year; batch: Batch; onSaved: () => void }) {
  const locked = batch.status === "locked";
  const months = monthList(year.starts, batch.through_date);
  const [forms, setForms] = useState<Record<string, Fm>>({});
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    (async () => {
      const om = await supabase
        .from("opening_months")
        .select("tax_period, paye, uif, sdl")
        .eq("tax_year", year.label);
      const fl = await supabase
        .from("emp201_filings")
        .select("tax_period, prn, submitted_on, paid_on, amount_paid")
        .gte("tax_period", year.starts)
        .lte("tax_period", batch.through_date);
      const f: Record<string, Fm> = {};
      months.forEach((m) => {
        f[m] = emptyFm();
      });
      ((om.data ?? []) as MonthRec[]).forEach((r) => {
        const k = r.tax_period.slice(0, 7);
        if (f[k]) {
          f[k].paye = String(r.paye);
          f[k].uif = String(r.uif);
          f[k].sdl = String(r.sdl);
        }
      });
      ((fl.data ?? []) as FilingRec[]).forEach((r) => {
        const k = r.tax_period.slice(0, 7);
        if (f[k]) {
          f[k].prn = r.prn ?? "";
          f[k].submitted = r.submitted_on ?? "";
          f[k].paid = r.paid_on ?? "";
          f[k].amount = r.amount_paid == null ? "" : String(r.amount_paid);
        }
      });
      setForms(f);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year.label, batch.through_date]);

  function set(m: string, k: keyof Fm, v: string) {
    setForms({ ...forms, [m]: { ...(forms[m] ?? emptyFm()), [k]: v } });
  }

  async function save() {
    setMsg("");
    setOk("");
    for (const m of months) {
      const f = forms[m];
      if (!f) continue;
      if ([f.paye, f.uif, f.sdl].some((v) => v.trim() !== "")) {
        const { error } = await supabase.from("opening_months").upsert({
          tax_year: year.label,
          tax_period: m + "-01",
          paye: Number(f.paye || 0),
          uif: Number(f.uif || 0),
          sdl: Number(f.sdl || 0),
        });
        if (error) return setMsg(m + ": " + error.message);
      }
      if ([f.prn, f.submitted, f.paid, f.amount].some((v) => v.trim() !== "")) {
        const prn = f.prn.replace(/\s/g, "");
        if (prn && prn.length !== 19) return setMsg(m + ": the payment reference number (PRN) has 19 characters.");
        const { error } = await supabase.from("emp201_filings").upsert({
          tax_period: m + "-01",
          prn: prn || null,
          submitted_on: f.submitted || null,
          paid_on: f.paid || null,
          amount_paid: f.amount.trim() === "" ? null : Number(f.amount),
          note: "Processed in the previous system",
        });
        if (error) return setMsg(m + ": " + error.message);
      }
    }
    setOk("Saved.");
    onSaved();
  }

  const input = (m: string, k: keyof Fm, ph: string, type = "text") => (
    <input
      type={type}
      step={type === "number" ? "0.01" : undefined}
      placeholder={ph}
      value={forms[m]?.[k] ?? ""}
      disabled={locked}
      onChange={(e) => set(m, k, e.target.value)}
      style={{ padding: 6, width: type === "date" ? 140 : 110 }}
    />
  );

  return (
    <div style={card}>
      <h3>Months processed in the old system</h3>
      <p>
        For each month: the PAYE, UIF (employee plus employer together) and SDL totals declared on the EMP201, and, if known,
        the payment details.
      </p>
      {months.map((m) => (
        <div key={m} style={{ borderBottom: "1px solid #ddd", padding: "6px 0" }}>
          <b>{m}</b>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
            {input(m, "paye", "PAYE", "number")}
            {input(m, "uif", "UIF total", "number")}
            {input(m, "sdl", "SDL", "number")}
            {input(m, "prn", "PRN (19 characters)")}
            {input(m, "submitted", "Submitted", "date")}
            {input(m, "paid", "Paid on", "date")}
            {input(m, "amount", "Amount paid", "number")}
          </div>
        </div>
      ))}
      {!locked && <button onClick={save} style={{ marginTop: 10 }}>Save months</button>}
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}
    </div>
  );
}

function YtdBox({ year, batch, onSaved }: { year: Year; batch: Batch; onSaved: () => void }) {
  const locked = batch.status === "locked";
  const [emps, setEmps] = useState<EmpRow[]>([]);
  const [sel, setSel] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name")
      .order("employee_number")
      .then(({ data }) => setEmps((data ?? []) as EmpRow[]));
  }, []);

  async function pick(id: string) {
    setSel(id);
    setMsg("");
    setOk("");
    const v: Record<string, string> = {};
    YTD_FIELDS.forEach(([k]) => {
      v[k] = "";
    });
    if (id) {
      const { data } = await supabase
        .from("opening_employee_ytd")
        .select("*")
        .eq("tax_year", year.label)
        .eq("employee_id", Number(id))
        .maybeSingle();
      if (data) {
        const row = data as Record<string, number>;
        YTD_FIELDS.forEach(([k]) => {
          v[k] = String(row[k]);
        });
      }
    }
    setVals(v);
  }

  async function save() {
    setMsg("");
    setOk("");
    const row: Record<string, number | string> = { tax_year: year.label, employee_id: Number(sel) };
    for (const [k, label] of YTD_FIELDS) {
      const raw = (vals[k] ?? "").trim();
      const n = Number(raw === "" ? 0 : raw);
      if (Number.isNaN(n) || n < 0) return setMsg("Check the value for " + label + ".");
      row[k] = k === "months_paid" ? Math.round(n) : n;
    }
    const { error } = await supabase.from("opening_employee_ytd").upsert(row);
    if (error) return setMsg(error.message);
    setOk("Saved.");
    onSaved();
  }

  async function remove() {
    setMsg("");
    setOk("");
    if (!window.confirm("Remove this employee's opening totals?")) return;
    const { error } = await supabase
      .from("opening_employee_ytd")
      .delete()
      .eq("tax_year", year.label)
      .eq("employee_id", Number(sel));
    if (error) return setMsg(error.message);
    pick(sel);
    onSaved();
  }

  return (
    <div style={card}>
      <h3>Year-to-date totals per employee</h3>
      <p>Totals from the start of the tax year up to the last day covered by the old system. Include employees who have already left.</p>
      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 10 }}>
        <option value="">Choose an employee...</option>
        {emps.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
          </option>
        ))}
      </select>
      {sel && (
        <div style={{ display: "grid", gap: 6, maxWidth: 360 }}>
          {YTD_FIELDS.map(([k, label]) => (
            <label key={k} style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 8, alignItems: "center" }}>
              {label}
              <input
                type="number"
                step={k === "months_paid" ? "1" : "0.01"}
                min="0"
                value={vals[k] ?? ""}
                disabled={locked}
                onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
                style={{ padding: 6 }}
              />
            </label>
          ))}
          {!locked && (
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={save}>Save totals</button>
              <button onClick={remove}>Remove</button>
            </div>
          )}
        </div>
      )}
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}
    </div>
  );
}

function LeaveBox({ year, batch }: { year: Year; batch: Batch }) {
  const locked = batch.status === "locked";
  const [emps, setEmps] = useState<EmpRow[]>([]);
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [sel, setSel] = useState("");
  const [vals, setVals] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState<Record<number, number>>({});
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name")
      .order("employee_number")
      .then(({ data }) => setEmps((data ?? []) as EmpRow[]));
    supabase
      .from("leave_types")
      .select("id, name")
      .order("name")
      .then(({ data }) => setTypes((data ?? []) as LeaveType[]));
  }, []);

  async function pick(id: string) {
    setSel(id);
    setMsg("");
    setOk("");
    const v: Record<number, string> = {};
    const s: Record<number, number> = {};
    if (id) {
      const { data } = await supabase
        .from("leave_requests")
        .select("leave_type_id, days")
        .eq("employee_id", Number(id))
        .eq("is_opening", true);
      ((data ?? []) as { leave_type_id: number; days: number }[]).forEach((r) => {
        v[r.leave_type_id] = String(r.days);
        s[r.leave_type_id] = Number(r.days);
      });
    }
    setVals(v);
    setSaved(s);
  }

  async function save() {
    setMsg("");
    setOk("");
    for (const t of types) {
      const raw = (vals[t.id] ?? "").trim();
      const n = Number(raw === "" ? 0 : raw);
      if (Number.isNaN(n) || n < 0) return setMsg("Check the days for " + t.name + ".");
      if (n !== Number(saved[t.id] ?? 0)) {
        const { error } = await supabase.rpc("set_opening_leave", {
          p_emp: Number(sel),
          p_type: t.id,
          p_days: n,
          p_tax_year: year.label,
        });
        if (error) return setMsg(t.name + ": " + error.message);
      }
    }
    setOk("Saved.");
    pick(sel);
  }

  return (
    <div style={card}>
      <h3>Leave already taken in the current leave cycle</h3>
      <p>Days of each leave type the employee has already taken in their current cycle, from the old system.</p>
      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 10 }}>
        <option value="">Choose an employee...</option>
        {emps.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
          </option>
        ))}
      </select>
      {sel && (
        <div style={{ display: "grid", gap: 6, maxWidth: 360 }}>
          {types.map((t) => (
            <label key={t.id} style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center" }}>
              {t.name}
              <input
                type="number"
                step="0.5"
                min="0"
                value={vals[t.id] ?? ""}
                disabled={locked}
                onChange={(e) => setVals({ ...vals, [t.id]: e.target.value })}
                style={{ padding: 6 }}
              />
            </label>
          ))}
          {!locked && <button onClick={save}>Save leave taken</button>}
        </div>
      )}
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}
    </div>
  );
}

export default function OpeningBalances() {
  const [years, setYears] = useState<Year[]>([]);
  const [label, setLabel] = useState("");
  const [batch, setBatch] = useState<Batch | null>(null);
  const [through, setThrough] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase
      .from("tax_years")
      .select("label, starts, ends")
      .order("starts", { ascending: false })
      .then(({ data }) => {
        const ys = (data ?? []) as Year[];
        setYears(ys);
        if (ys.length > 0) setLabel(ys[0].label);
      });
  }, []);

  async function loadBatch(l: string) {
    const { data } = await supabase.from("opening_batches").select("*").eq("tax_year", l).maybeSingle();
    const b = (data ?? null) as Batch | null;
    setBatch(b);
    setThrough(b?.through_date ?? "");
    setNote(b?.note ?? "");
  }

  useEffect(() => {
    if (label) loadBatch(label);
  }, [label]);

  const year = years.find((y) => y.label === label);

  async function saveBatch() {
    setMsg("");
    setOk("");
    const { error } = await supabase.rpc("set_opening_batch", {
      p_tax_year: label,
      p_through: through,
      p_note: note || null,
    });
    if (error) return setMsg(error.message);
    setOk("Saved.");
    loadBatch(label);
    setTick((t) => t + 1);
  }

  async function lock() {
    setMsg("");
    setOk("");
    if (!window.confirm("Lock these opening balances? After this nothing can be changed without unlocking, and every unlock is logged.")) return;
    const { error } = await supabase.rpc("lock_opening_balances", { p_tax_year: label });
    if (error) return setMsg(error.message);
    setOk("Locked.");
    loadBatch(label);
  }

  async function unlock() {
    setMsg("");
    setOk("");
    const reason = window.prompt("Why must these opening balances be unlocked?");
    if (!reason || !reason.trim()) return;
    const { error } = await supabase.rpc("unlock_opening_balances", { p_tax_year: label, p_reason: reason.trim() });
    if (error) return setMsg(error.message);
    setOk("Unlocked.");
    loadBatch(label);
  }

  const locked = batch?.status === "locked";

  return (
    <div>
      <h2>Opening balances</h2>
      <p style={{ maxWidth: 620 }}>
        Only needed if SiteRoll takes over part-way through a tax year. Figures come from the old system and must be checked
        by the accounting firm before they are locked.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ok && <p style={{ color: "green" }}>{ok}</p>}

      <select value={label} onChange={(e) => setLabel(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        {years.map((y) => (
          <option key={y.label} value={y.label}>Tax year {y.label}</option>
        ))}
      </select>

      <div style={card}>
        <h3>Cut-off</h3>
        <p>The last day of the last month processed in the old system (for example 31 October if SiteRoll starts with November).</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input type="date" value={through} disabled={locked} onChange={(e) => setThrough(e.target.value)} />
          <input placeholder="Note (optional)" value={note} disabled={locked} onChange={(e) => setNote(e.target.value)} style={{ padding: 6 }} />
          {!locked && <button onClick={saveBatch} disabled={!through}>Save cut-off</button>}
        </div>
        {batch && (
          <p>
            Status: <b>{batch.status}</b>
            {locked && <> <button onClick={unlock}>Unlock</button></>}
          </p>
        )}
      </div>

      {year && batch && (
        <>
          <MonthsBox key={"m" + label + batch.through_date + batch.status} year={year} batch={batch} onSaved={() => setTick((t) => t + 1)} />
          <YtdBox key={"y" + label + batch.status} year={year} batch={batch} onSaved={() => setTick((t) => t + 1)} />
          <LeaveBox key={"l" + label + batch.status} year={year} batch={batch} />
          <Totals year={label} tick={tick} />
          {!locked && (
            <button onClick={lock} style={{ padding: 10 }}>Lock the opening balances</button>
          )}
        </>
      )}
    </div>
  );
}
