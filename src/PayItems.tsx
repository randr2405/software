import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Item = {
  id: number;
  code: string;
  name: string;
  kind: string;
  is_system: boolean;
  taxable: boolean;
  uif_applies: boolean;
  sdl_applies: boolean;
  reduces_taxable_income: boolean;
  is_active: boolean;
  description: string | null;
};
type EmpRow = { id: number; employee_number: string; first_name: string; last_name: string };
type Assigned = {
  id: number;
  amount: number;
  percent_of_basic: number | null;
  total_amount: number | null;
  already_paid: number;
  start_date: string;
  end_date: string | null;
  note: string | null;
  payroll_items: { code: string; name: string; kind: string } | null;
};

const KINDS: Record<string, string> = {
  earning: "Earnings",
  deduction: "Deductions",
  company_contribution: "Company contributions",
  fringe_benefit: "Fringe benefits",
};

const today = () => new Date().toLocaleDateString("en-CA");
const money = (v: number) => "R " + Number(v).toFixed(2);

function Catalogue() {
  const [items, setItems] = useState<Item[]>([]);
  const [msg, setMsg] = useState("");
  const [f, setF] = useState({
    code: "",
    name: "",
    kind: "earning",
    taxable: false,
    uif_applies: false,
    sdl_applies: false,
    reduces_taxable_income: false,
  });

  async function load() {
    const { data, error } = await supabase.from("payroll_items").select("*").order("code");
    if (error) setMsg(error.message);
    setItems((data ?? []) as Item[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.from("payroll_items").insert({
      ...f,
      code: f.code.trim().toUpperCase(),
      name: f.name.trim(),
    });
    if (error) return setMsg(error.message);
    setF({ ...f, code: "", name: "" });
    load();
  }

  async function toggle(i: Item) {
    const { error } = await supabase.from("payroll_items").update({ is_active: !i.is_active }).eq("id", i.id);
    if (error) setMsg(error.message);
    load();
  }

  const check = (k: "taxable" | "uif_applies" | "sdl_applies" | "reduces_taxable_income", label: string) => (
    <label>
      <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /> {label}
    </label>
  );

  const flags = (i: Item) =>
    [i.taxable && "taxable", i.uif_applies && "UIF", i.sdl_applies && "SDL", i.reduces_taxable_income && "reduces tax"]
      .filter(Boolean)
      .join(", ");

  return (
    <div>
      <h2>Pay items</h2>
      <p style={{ maxWidth: 520 }}>
        These are the lines that can appear on a payslip. The tax flags are starting values:
        the accounting firm should confirm them.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {Object.keys(KINDS).map((k) => (
        <div key={k} style={{ marginBottom: 14 }}>
          <b>{KINDS[k]}</b>
          {items
            .filter((i) => i.kind === k)
            .map((i) => (
              <div key={i.id} style={{ marginTop: 4, opacity: i.is_active ? 1 : 0.5 }}>
                {i.code}: {i.name}{" "}
                <small>
                  {i.is_system ? "(calculated automatically)" : flags(i) ? "(" + flags(i) + ")" : ""}
                </small>{" "}
                {!i.is_system && (
                  <button onClick={() => toggle(i)}>{i.is_active ? "Deactivate" : "Activate"}</button>
                )}
              </div>
            ))}
        </div>
      ))}

      <h3>Add a pay item</h3>
      <form onSubmit={add} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
        <input placeholder="Code (e.g. CELL)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required style={{ padding: 8 }} />
        <input placeholder="Name (e.g. Cellphone allowance)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required style={{ padding: 8 }} />
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={{ padding: 8 }}>
          <option value="earning">Earning</option>
          <option value="deduction">Deduction</option>
          <option value="company_contribution">Company contribution</option>
          <option value="fringe_benefit">Fringe benefit</option>
        </select>
        {check("taxable", "Counts as taxable income")}
        {check("uif_applies", "Counts for UIF")}
        {check("sdl_applies", "Counts for SDL")}
        {check("reduces_taxable_income", "Reduces taxable income (like retirement fund contributions)")}
        <button type="submit" style={{ padding: 10 }}>Add pay item</button>
      </form>
    </div>
  );
}

function Assign() {
  const [emps, setEmps] = useState<EmpRow[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState("");
  const [rows, setRows] = useState<Assigned[]>([]);
  const [bal, setBal] = useState<Record<number, number>>({});
  const [itemId, setItemId] = useState("");
  const [mode, setMode] = useState<"fixed" | "percent">("fixed");
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("");
  const [loanTotal, setLoanTotal] = useState("");
  const [alreadyPaid, setAlreadyPaid] = useState("");
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name")
      .order("employee_number")
      .then(({ data }) => setEmps((data ?? []) as EmpRow[]));
    supabase
      .from("payroll_items")
      .select("*")
      .eq("is_active", true)
      .eq("is_system", false)
      .order("code")
      .then(({ data }) => setItems((data ?? []) as Item[]));
  }, []);

  const picked = items.find((i) => i.id === Number(itemId));

  async function loadFor(id: string) {
    if (!id) {
      setRows([]);
      setBal({});
      return;
    }
    const { data, error } = await supabase
      .from("employee_payroll_items")
      .select("id, amount, percent_of_basic, total_amount, already_paid, start_date, end_date, note, payroll_items(code, name, kind)")
      .eq("employee_id", Number(id))
      .order("start_date", { ascending: false });
    if (error) setMsg(error.message);
    const list = (data ?? []) as unknown as Assigned[];
    setRows(list);
    const b: Record<number, number> = {};
    await Promise.all(
      list
        .filter((r) => r.total_amount != null)
        .map(async (r) => {
          const res = await supabase.rpc("item_balance", { p_item_id: r.id });
          if (!res.error) b[r.id] = Number(res.data);
        })
    );
    setBal(b);
  }

  function pick(id: string) {
    setSel(id);
    setMsg("");
    loadFor(id);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    if (mode === "fixed" && !(Number(amount) > 0)) return setMsg("Enter the amount per month.");
    if (mode === "percent" && !(Number(percent) > 0 && Number(percent) <= 100))
      return setMsg("Enter a percentage between 0 and 100.");
    if (loanTotal.trim() && !(Number(loanTotal) > 0)) return setMsg("The total amount must be more than zero.");

    const { error } = await supabase.from("employee_payroll_items").insert({
      employee_id: Number(sel),
      item_id: Number(itemId),
      amount: mode === "fixed" ? Number(amount) : 0,
      percent_of_basic: mode === "percent" ? Number(percent) : null,
      total_amount: loanTotal.trim() ? Number(loanTotal) : null,
      already_paid: alreadyPaid.trim() ? Number(alreadyPaid) : 0,
      start_date: start,
      end_date: end || null,
      note: note.trim() || null,
    });
    if (error) return setMsg(error.message);
    setItemId("");
    setAmount("");
    setPercent("");
    setLoanTotal("");
    setAlreadyPaid("");
    setEnd("");
    setNote("");
    loadFor(sel);
  }

  async function endToday(id: number) {
    const { error } = await supabase.from("employee_payroll_items").update({ end_date: today() }).eq("id", id);
    if (error) setMsg(error.message);
    loadFor(sel);
  }

  const isCurrent = (r: Assigned) => !r.end_date || r.end_date >= today();

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Items for an employee</h2>
      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose an employee...</option>
        {emps.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
          </option>
        ))}
      </select>

      {sel && (
        <>
          {msg && <p style={{ color: "crimson" }}>{msg}</p>}
          {rows.length === 0 && <p>No items assigned yet.</p>}
          {rows.map((r) => (
            <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 8, marginBottom: 6, opacity: isCurrent(r) ? 1 : 0.5 }}>
              <b>{r.payroll_items?.name}</b> ({KINDS[r.payroll_items?.kind ?? ""] ?? ""}):{" "}
              {r.percent_of_basic != null ? r.percent_of_basic + "% of basic pay" : money(r.amount) + " per month"}
              <br />
              From {r.start_date}
              {r.end_date ? " to " + r.end_date : " (ongoing)"}
              {r.total_amount != null && (
                <>
                  <br />
                  Loan of {money(r.total_amount)}
                  {Number(r.already_paid) > 0 ? " (" + money(r.already_paid) + " repaid before SiteRoll)" : ""}:{" "}
                  <b>{bal[r.id] == null ? "..." : Number(bal[r.id]) <= 0 ? "fully repaid" : money(bal[r.id]) + " still to repay"}</b>
                </>
              )}
              {r.note && (<><br />{r.note}</>)}
              {isCurrent(r) && (
                <div><button onClick={() => endToday(r.id)} style={{ marginTop: 4 }}>End today</button></div>
              )}
            </div>
          ))}

          <h3>Assign an item</h3>
          <form onSubmit={add} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
            <select value={itemId} onChange={(e) => setItemId(e.target.value)} required style={{ padding: 8 }}>
              <option value="">Pay item...</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({KINDS[i.kind]})
                </option>
              ))}
            </select>
            <select value={mode} onChange={(e) => setMode(e.target.value as "fixed" | "percent")} style={{ padding: 8 }}>
              <option value="fixed">Fixed amount per month</option>
              <option value="percent">Percentage of basic pay</option>
            </select>
            {mode === "fixed" ? (
              <input type="number" step="0.01" min="0" placeholder="Amount per month (R)" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ padding: 8 }} />
            ) : (
              <input type="number" step="0.01" min="0" max="100" placeholder="Percentage of basic pay (e.g. 7.5)" value={percent} onChange={(e) => setPercent(e.target.value)} style={{ padding: 8 }} />
            )}
            {picked?.kind === "deduction" && (
              <>
                <input type="number" step="0.01" min="0" placeholder="Loan: total amount (stops when repaid, optional)" value={loanTotal} onChange={(e) => setLoanTotal(e.target.value)} style={{ padding: 8 }} />
                {loanTotal.trim() !== "" && (
                  <input type="number" step="0.01" min="0" placeholder="Already repaid before SiteRoll (optional)" value={alreadyPaid} onChange={(e) => setAlreadyPaid(e.target.value)} style={{ padding: 8 }} />
                )}
              </>
            )}
            <label>Start date <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
            <label>End date (optional) <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
            <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ padding: 8 }} />
            <button type="submit" style={{ padding: 10 }}>Assign item</button>
          </form>
        </>
      )}
    </div>
  );
}

export default function PayItems() {
  return (
    <div>
      <Catalogue />
      <Assign />
    </div>
  );
}
