import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type EmpRow = { id: number; employee_number: string; first_name: string; last_name: string };
type Hist = {
  id: number;
  changed_at: string;
  old_monthly_salary: number | null;
  new_monthly_salary: number | null;
  old_hourly_rate: number | null;
  new_hourly_rate: number | null;
};

const EMPTY_EMP = {
  job_title: "",
  department: "",
  employment_type: "permanent",
  pay_type: "salary",
  monthly_salary: "",
  hourly_rate: "", days_per_week: "5",
  hours_per_week: "",
};

const blank = (v: string) => (v.trim() === "" ? null : v.trim());
const num = (v: string) => (v.trim() === "" ? null : Number(v));

function CompanySection({ isAdmin }: { isAdmin: boolean }) {
  const [f, setF] = useState({
    company_name: "",
    trading_name: "",
    registration_number: "",
    physical_address: "",
    paye_reference: "",
    uif_reference: "",
    sdl_reference: "",
    pay_frequency: "monthly",
    pay_day: "25",
  });
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("company_settings")
      .select("*")
      .eq("id", 1)
      .single()
      .then(({ data, error }) => {
        if (error || !data) return setMsg(error?.message ?? "No company settings found.");
        setF({
          company_name: data.company_name ?? "",
          trading_name: data.trading_name ?? "",
          registration_number: data.registration_number ?? "",
          physical_address: data.physical_address ?? "",
          paye_reference: data.paye_reference ?? "",
          uif_reference: data.uif_reference ?? "",
          sdl_reference: data.sdl_reference ?? "",
          pay_frequency: data.pay_frequency,
          pay_day: String(data.pay_day),
        });
      });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    const { error } = await supabase
      .from("company_settings")
      .update({
        company_name: f.company_name.trim(),
        trading_name: blank(f.trading_name),
        registration_number: blank(f.registration_number),
        physical_address: blank(f.physical_address),
        paye_reference: blank(f.paye_reference),
        uif_reference: blank(f.uif_reference),
        sdl_reference: blank(f.sdl_reference),
        pay_frequency: f.pay_frequency,
        pay_day: Number(f.pay_day),
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    if (error) setMsg(error.message);
    else setOk("Company settings saved.");
  }

  const field = (k: keyof typeof f, label: string, placeholder = "") => (
    <label style={{ display: "grid", gap: 4 }}>
      {label}
      <input
        value={f[k]}
        placeholder={placeholder}
        disabled={!isAdmin}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
        style={{ padding: 8 }}
      />
    </label>
  );

  return (
    <div>
      <h2>Company settings</h2>
      {!isAdmin && <p>Only an admin can change these.</p>}
      <form onSubmit={save} style={{ display: "grid", gap: 10, maxWidth: 420 }}>
        {field("company_name", "Company name")}
        {field("trading_name", "Trading name")}
        {field("registration_number", "Registration number")}
        {field("physical_address", "Physical address")}
        {field("paye_reference", "PAYE reference", "starts with 7")}
        {field("uif_reference", "UIF reference", "starts with U")}
        {field("sdl_reference", "SDL reference", "starts with L")}
        <label style={{ display: "grid", gap: 4 }}>
          Pay frequency
          <select
            value={f.pay_frequency}
            disabled={!isAdmin}
            onChange={(e) => setF({ ...f, pay_frequency: e.target.value })}
            style={{ padding: 8 }}
          >
            <option value="monthly">Monthly</option>
            <option value="fortnightly">Fortnightly</option>
            <option value="weekly">Weekly</option>
          </select>
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          Pay day (day of the month, for monthly pay)
          <input
            type="number"
            min={1}
            max={31}
            value={f.pay_day}
            disabled={!isAdmin}
            onChange={(e) => setF({ ...f, pay_day: e.target.value })}
            style={{ padding: 8 }}
          />
        </label>
        {isAdmin && <button type="submit" style={{ padding: 10 }}>Save company settings</button>}
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
        {ok && <p style={{ color: "green" }}>{ok}</p>}
      </form>
    </div>
  );
}

function EmploymentSection() {
  const [emps, setEmps] = useState<EmpRow[]>([]);
  const [sel, setSel] = useState("");
  const [f, setF] = useState(EMPTY_EMP);
  const [hist, setHist] = useState<Hist[]>([]);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name")
      .order("employee_number")
      .then(({ data }) => setEmps((data ?? []) as EmpRow[]));
  }, []);

  async function loadHistory(id: number) {
    const h = await supabase
      .from("salary_history")
      .select("id, changed_at, old_monthly_salary, new_monthly_salary, old_hourly_rate, new_hourly_rate")
      .eq("employee_id", id)
      .order("changed_at", { ascending: false })
      .limit(5);
    setHist((h.data ?? []) as Hist[]);
  }

  async function pick(id: string) {
    setSel(id);
    setMsg("");
    setOk("");
    if (!id) {
      setF(EMPTY_EMP);
      setHist([]);
      return;
    }
    const r = await supabase
      .from("employee_employment")
      .select("*")
      .eq("employee_id", Number(id))
      .maybeSingle();
    const d = r.data;
    setF(
      d
        ? {
            job_title: d.job_title ?? "",
            department: d.department ?? "",
            employment_type: d.employment_type,
            pay_type: d.pay_type,
            monthly_salary: d.monthly_salary == null ? "" : String(d.monthly_salary),
            hourly_rate: d.hourly_rate == null ? "" : String(d.hourly_rate),
            hours_per_week: d.hours_per_week == null ? "" : String(d.hours_per_week), days_per_week: String(d.days_per_week ?? 5),
          }
        : EMPTY_EMP
    );
    loadHistory(Number(id));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    if (!sel) return setMsg("Choose an employee first.");
    if (f.pay_type === "salary" && !f.monthly_salary.trim())
      return setMsg("Enter the monthly salary.");
    if (f.pay_type === "hourly" && !f.hourly_rate.trim())
      return setMsg("Enter the hourly rate.");

    const { error } = await supabase.from("employee_employment").upsert({
      employee_id: Number(sel),
      job_title: blank(f.job_title),
      department: blank(f.department),
      employment_type: f.employment_type,
      pay_type: f.pay_type,
      monthly_salary: f.pay_type === "salary" ? num(f.monthly_salary) : null,
      hourly_rate: f.pay_type === "hourly" ? num(f.hourly_rate) : null,
      hours_per_week: num(f.hours_per_week), days_per_week: Number(f.days_per_week),
      updated_at: new Date().toISOString(),
    });
    if (error) return setMsg(error.message);
    setOk("Employment details saved.");
    loadHistory(Number(sel));
  }

  const money = (v: number | null) => (v == null ? "-" : "R " + Number(v).toFixed(2));

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Employment details</h2>
      <select value={sel} onChange={(e) => pick(e.target.value)} style={{ padding: 8, marginBottom: 12 }}>
        <option value="">Choose an employee...</option>
        {emps.map((x) => (
          <option key={x.id} value={x.id}>
            {x.employee_number} - {x.first_name} {x.last_name}
          </option>
        ))}
      </select>

      {sel && (
        <form onSubmit={save} style={{ display: "grid", gap: 10, maxWidth: 420 }}>
          <input placeholder="Job title" value={f.job_title} onChange={(e) => setF({ ...f, job_title: e.target.value })} style={{ padding: 8 }} />
          <input placeholder="Department" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} style={{ padding: 8 }} />
          <select value={f.employment_type} onChange={(e) => setF({ ...f, employment_type: e.target.value })} style={{ padding: 8 }}>
            <option value="permanent">Permanent</option>
            <option value="fixed_term">Fixed term</option>
            <option value="part_time">Part time</option>
            <option value="casual">Casual</option>
          </select>
          <select value={f.pay_type} onChange={(e) => setF({ ...f, pay_type: e.target.value })} style={{ padding: 8 }}>
            <option value="salary">Monthly salary</option>
            <option value="hourly">Hourly rate</option>
          </select>
          {f.pay_type === "salary" ? (
            <input type="number" step="0.01" min="0" placeholder="Monthly salary (R)" value={f.monthly_salary} onChange={(e) => setF({ ...f, monthly_salary: e.target.value })} style={{ padding: 8 }} />
          ) : (
            <input type="number" step="0.01" min="0" placeholder="Hourly rate (R)" value={f.hourly_rate} onChange={(e) => setF({ ...f, hourly_rate: e.target.value })} style={{ padding: 8 }} />
          )}
          <select value={f.days_per_week} onChange={(e) => setF({ ...f, days_per_week: e.target.value })} style={{ padding: 8 }}><option value="5">Works 5 days a week (Monday to Friday)</option><option value="6">Works 6 days a week (Monday to Saturday)</option></select>
          <input type="number" step="0.5" min="0" max="45" placeholder="Ordinary hours per week (max 45)" value={f.hours_per_week} onChange={(e) => setF({ ...f, hours_per_week: e.target.value })} style={{ padding: 8 }} />
          <button type="submit" style={{ padding: 10 }}>Save employment details</button>
          {msg && <p style={{ color: "crimson" }}>{msg}</p>}
          {ok && <p style={{ color: "green" }}>{ok}</p>}
        </form>
      )}

      {sel && hist.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <b>Pay history</b>
          {hist.map((h) => (
            <div key={h.id}>
              {new Date(h.changed_at).toLocaleString()}: salary {money(h.old_monthly_salary)} to{" "}
              {money(h.new_monthly_salary)}, hourly {money(h.old_hourly_rate)} to {money(h.new_hourly_rate)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PayrollSetup({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div>
      <CompanySection isAdmin={isAdmin} />
      <EmploymentSection />
    </div>
  );
}

