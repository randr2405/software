import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Emp = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  email: string;
  start_date: string;
  role: string;
  manager_id: number | null;
  is_active: boolean;
};
type LogRow = {
  id: number;
  changed_at: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  employees: { first_name: string; last_name: string } | null;
  changer: { first_name: string; last_name: string } | null;
};

const BANKS = [
  "ABSA", "African Bank", "Capitec", "Discovery Bank", "FNB",
  "Investec", "Nedbank", "Standard Bank", "TymeBank", "Other",
];

const EMPTY_P = {
  id_number: "",
  tax_number: "",
  bank_name: "",
  account_holder: "",
  account_number: "",
  branch_code: "",
  account_type: "",
};

function ChangeLog() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase
      .from("employee_change_log")
      .select(
        "id, changed_at, field, old_value, new_value, employees!employee_id(first_name, last_name), changer:employees!changed_by(first_name, last_name)"
      )
      .order("changed_at", { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) setMsg(error.message);
        setRows((data ?? []) as unknown as LogRow[]);
      });
  }, []);

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Change log (last 50)</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {rows.length === 0 && <p>No changes recorded yet.</p>}
      {rows.map((r) => (
        <div key={r.id} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
          {new Date(r.changed_at).toLocaleString()}:{" "}
          <b>{r.changer ? r.changer.first_name + " " + r.changer.last_name : "Database / system"}</b> changed{" "}
          <b>{r.field}</b> for {r.employees?.first_name} {r.employees?.last_name}
          {r.field !== "created" && (
            <>
              {" "}({r.old_value ?? "empty"}{" -> "}{r.new_value ?? "empty"})
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export default function EditStaff({ myRole }: { myRole: string }) {
  const [list, setList] = useState<Emp[]>([]);
  const [sel, setSel] = useState("");
  const [f, setF] = useState({
    employee_number: "",
    first_name: "",
    last_name: "",
    email: "",
    start_date: "",
    role: "employee",
    manager_id: "",
    is_active: true,
  });
  const [p, setP] = useState(EMPTY_P);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [logKey, setLogKey] = useState(0);

  async function load() {
    const { data, error } = await supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name, email, start_date, role, manager_id, is_active")
      .order("employee_number");
    if (error) setMsg(error.message);
    setList((data ?? []) as Emp[]);
  }

  useEffect(() => {
    load();
  }, []);

  const cur = list.find((x) => x.id === Number(sel));

  function pick(id: string) {
    setSel(id);
    setMsg("");
    setOk("");
    setP(EMPTY_P);
    const e = list.find((x) => x.id === Number(id));
    if (e) {
      setF({
        employee_number: e.employee_number,
        first_name: e.first_name,
        last_name: e.last_name,
        email: e.email,
        start_date: e.start_date,
        role: e.role,
        manager_id: e.manager_id ? String(e.manager_id) : "",
        is_active: e.is_active,
      });
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    if (!cur) return;

    const upd: Record<string, string | number | boolean | null> = {};
    if (f.employee_number.trim() !== cur.employee_number) upd.employee_number = f.employee_number.trim();
    if (f.first_name.trim() !== cur.first_name) upd.first_name = f.first_name.trim();
    if (f.last_name.trim() !== cur.last_name) upd.last_name = f.last_name.trim();
    if (f.email.trim().toLowerCase() !== cur.email) upd.email = f.email.trim().toLowerCase();
    if (f.start_date !== cur.start_date) upd.start_date = f.start_date;
    if (f.role !== cur.role) upd.role = f.role;
    const mgr = f.manager_id ? Number(f.manager_id) : null;
    if (mgr !== cur.manager_id) upd.manager_id = mgr;
    if (f.is_active !== cur.is_active) upd.is_active = f.is_active;

    (Object.keys(p) as (keyof typeof EMPTY_P)[]).forEach((k) => {
      if (p[k].trim() !== "") upd[k] = p[k].trim();
    });

    if (upd.account_number && !/^[0-9]{5,16}$/.test(String(upd.account_number)))
      return setMsg("The account number must be 5 to 16 digits, with no spaces.");
    if (upd.branch_code && !/^[0-9]{6}$/.test(String(upd.branch_code)))
      return setMsg("The branch code must be exactly 6 digits.");
    if (Object.keys(upd).length === 0) return setMsg("Nothing has changed.");

    const { data, error } = await supabase.from("employees").update(upd).eq("id", cur.id).select("id");
    if (error) return setMsg(error.message);
    if (!data || data.length === 0)
      return setMsg("Not saved. You are not allowed to change this person (only an admin can change HR and admin accounts).");

    setOk("Saved. Every change is recorded in the change log.");
    setP(EMPTY_P);
    setLogKey((k) => k + 1);
    load();
  }

  const managers = list.filter((x) => ["manager", "hr", "admin"].includes(x.role) && x.id !== Number(sel));

  const input = (k: keyof typeof EMPTY_P, placeholder: string) => (
    <input
      placeholder={placeholder}
      value={p[k]}
      onChange={(e) => setP({ ...p, [k]: e.target.value })}
      autoComplete="off"
      style={{ padding: 8 }}
    />
  );

  return (
    <div>
      <h2>Edit staff</h2>
      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose an employee...</option>
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
            {x.is_active ? "" : " (inactive)"}
          </option>
        ))}
      </select>

      {cur && (
        <form onSubmit={save} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
          <input placeholder="Employee number" value={f.employee_number} onChange={(e) => setF({ ...f, employee_number: e.target.value })} required style={{ padding: 8 }} />
          <input placeholder="First name" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} required style={{ padding: 8 }} />
          <input placeholder="Last name" value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} required style={{ padding: 8 }} />
          <input type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required style={{ padding: 8 }} />
          <label>
            Start date <input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} required />
          </label>
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} style={{ padding: 8 }}>
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
            {myRole === "admin" && <option value="hr">HR</option>}
            {myRole === "admin" && <option value="admin">Admin</option>}
          </select>
          <select value={f.manager_id} onChange={(e) => setF({ ...f, manager_id: e.target.value })} style={{ padding: 8 }}>
            <option value="">No manager</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} /> Active
            (untick when someone leaves. Their records are kept)
          </label>

          <b style={{ marginTop: 8 }}>Private details: leave a box empty to keep what is saved</b>
          {input("id_number", "New ID number")}
          {input("tax_number", "New tax number")}
          <select value={p.bank_name} onChange={(e) => setP({ ...p, bank_name: e.target.value })} style={{ padding: 8 }}>
            <option value="">Bank (keep current)</option>
            {BANKS.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          {input("account_holder", "New account holder name")}
          {input("account_number", "New account number (digits only)")}
          {input("branch_code", "New branch code (6 digits)")}
          <select value={p.account_type} onChange={(e) => setP({ ...p, account_type: e.target.value })} style={{ padding: 8 }}>
            <option value="">Account type (keep current)</option>
            <option value="cheque">Cheque / current</option>
            <option value="savings">Savings</option>
            <option value="transmission">Transmission</option>
          </select>

          <button type="submit" style={{ padding: 10 }}>Save changes</button>
          {msg && <p style={{ color: "crimson" }}>{msg}</p>}
          {ok && <p style={{ color: "green" }}>{ok}</p>}
        </form>
      )}

      {myRole === "admin" && <ChangeLog key={logKey} />}
    </div>
  );
}
