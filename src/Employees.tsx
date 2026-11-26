import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Emp = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  manager_id: number | null;
  is_active: boolean;
  user_id: string | null;
};

const EMPTY = {
  employee_number: "",
  first_name: "",
  last_name: "",
  email: "",
  start_date: "",
  role: "employee",
  manager_id: "",
  id_number: "",
  tax_number: "",
  bank_name: "",
  account_holder: "",
  account_number: "",
  branch_code: "",
  account_type: "",
};

const BANKS = [
  "ABSA", "African Bank", "Capitec", "Discovery Bank", "FNB",
  "Investec", "Nedbank", "Standard Bank", "TymeBank", "Other",
];

export default function Employees({ myRole }: { myRole: string }) {
  const [list, setList] = useState<Emp[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [shown, setShown] = useState<Record<number, string>>({});

  async function load() {
    const { data, error } = await supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name, email, role, manager_id, is_active, user_id")
      .order("employee_number");
    if (error) setMsg(error.message);
    setList((data ?? []) as Emp[]);
  }

  useEffect(() => {
    load();
  }, []);

  function set(field: string, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    const { error } = await supabase.from("employees").insert({
      employee_number: form.employee_number.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim().toLowerCase(),
      start_date: form.start_date,
      role: form.role,
      manager_id: form.manager_id ? Number(form.manager_id) : null,
      id_number: form.id_number.trim() || null,
      tax_number: form.tax_number.trim() || null,
      bank_name: form.bank_name || null,
      account_holder: form.account_holder.trim() || null,
      account_number: form.account_number.trim() || null,
      branch_code: form.branch_code.trim() || null,
      account_type: form.account_type || null,
    });
    if (error) return setMsg(error.message);
    setOk("Employee added. Now create their login in Supabase using the same email, so they can sign in.");
    setForm(EMPTY);
    load();
  }

  async function reveal(id: number) {
    setMsg("");
    const { data, error } = await supabase.rpc("employee_private", { emp_id: id });
    if (error) return setMsg(error.message);
    const r = data?.[0];
    const text =
      "ID number: " + (r?.id_number ?? "-") + "\n" +
      "Tax number: " + (r?.tax_number ?? "-") + "\n" +
      "Bank: " + (r?.bank_name ?? "-") + " (" + (r?.account_type ?? "-") + ")\n" +
      "Account holder: " + (r?.account_holder ?? "-") + "\n" +
      "Account number: " + (r?.account_number ?? "-") + "\n" +
      "Branch code: " + (r?.branch_code ?? "-");
    setShown({ ...shown, [id]: text });
  }

  function hide(id: number) {
    const copy = { ...shown };
    delete copy[id];
    setShown(copy);
  }

  const managers = list.filter((x) => ["manager", "hr", "admin"].includes(x.role));
  const nameOf = (id: number | null) => {
    const m = list.find((x) => x.id === id);
    return m ? m.first_name + " " + m.last_name : "-";
  };

  return (
    <div>
      <h2>Add employee</h2>
      <form onSubmit={add} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
        <input placeholder="Employee number (e.g. E003)" value={form.employee_number} onChange={(e) => set("employee_number", e.target.value)} required style={{ padding: 8 }} />
        <input placeholder="First name" value={form.first_name} onChange={(e) => set("first_name", e.target.value)} required style={{ padding: 8 }} />
        <input placeholder="Last name" value={form.last_name} onChange={(e) => set("last_name", e.target.value)} required style={{ padding: 8 }} />
        <input type="email" placeholder="Email (their login email)" value={form.email} onChange={(e) => set("email", e.target.value)} required style={{ padding: 8 }} />
        <label>
          Start date <input type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} required />
        </label>
        <select value={form.role} onChange={(e) => set("role", e.target.value)} style={{ padding: 8 }}>
          <option value="employee">Employee</option>
          <option value="manager">Manager</option>
          {myRole === "admin" && <option value="hr">HR</option>}
          {myRole === "admin" && <option value="admin">Admin</option>}
        </select>
        <select value={form.manager_id} onChange={(e) => set("manager_id", e.target.value)} style={{ padding: 8 }}>
          <option value="">No manager</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>
          ))}
        </select>
        <input placeholder="ID number (optional)" value={form.id_number} onChange={(e) => set("id_number", e.target.value)} style={{ padding: 8 }} />
        <input placeholder="Tax number (optional)" value={form.tax_number} onChange={(e) => set("tax_number", e.target.value)} style={{ padding: 8 }} />

        <b style={{ marginTop: 8 }}>Bank details (optional)</b>
        <select value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} style={{ padding: 8 }}>
          <option value="">Bank...</option>
          {BANKS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
        <input placeholder="Account holder name" value={form.account_holder} onChange={(e) => set("account_holder", e.target.value)} style={{ padding: 8 }} />
        <input
          placeholder="Account number (digits only)"
          value={form.account_number}
          onChange={(e) => set("account_number", e.target.value)}
          inputMode="numeric"
          pattern="[0-9]{5,16}"
          title="5 to 16 digits, no spaces"
          autoComplete="off"
          style={{ padding: 8 }}
        />
        <input
          placeholder="Branch code (6 digits)"
          value={form.branch_code}
          onChange={(e) => set("branch_code", e.target.value)}
          inputMode="numeric"
          pattern="[0-9]{6}"
          title="6 digits"
          autoComplete="off"
          style={{ padding: 8 }}
        />
        <select value={form.account_type} onChange={(e) => set("account_type", e.target.value)} style={{ padding: 8 }}>
          <option value="">Account type...</option>
          <option value="cheque">Cheque / current</option>
          <option value="savings">Savings</option>
          <option value="transmission">Transmission</option>
        </select>

        <button type="submit" style={{ padding: 10 }}>Add employee</button>
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
        {ok && <p style={{ color: "green" }}>{ok}</p>}
      </form>

      <h2 style={{ marginTop: 32 }}>Employees</h2>
      {list.map((x) => (
        <div key={x.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <b>{x.first_name} {x.last_name}</b> ({x.employee_number})
          <br />
          {x.email} | {x.role} | Manager: {nameOf(x.manager_id)}
          <br />
          Login: {x.user_id ? "linked" : "not created yet"}
          <div style={{ marginTop: 6 }}>
            {shown[x.id] ? (
              <>
                <button onClick={() => hide(x.id)}>Hide private details</button>
                <div style={{ whiteSpace: "pre-line", marginTop: 6 }}>{shown[x.id]}</div>
              </>
            ) : (
              <button onClick={() => reveal(x.id)}>Show private details (logged)</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
