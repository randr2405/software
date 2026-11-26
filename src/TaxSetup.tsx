import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Year = {
  label: string;
  starts: string;
  ends: string;
  primary_rebate: number;
  secondary_rebate: number;
  tertiary_rebate: number;
  medical_credit_member: number;
  medical_credit_first_dependant: number;
  medical_credit_additional: number;
  retirement_rate: number;
  retirement_annual_cap: number;
};
type Bracket = { tax_year: string; over_amount: number; base_tax: number; rate: number };
type EmpRow = { id: number; employee_number: string; first_name: string; last_name: string };

const num = (v: number) => Number(v).toLocaleString("en-ZA", { maximumFractionDigits: 2 });

function Tables() {
  const [years, setYears] = useState<Year[]>([]);
  const [brackets, setBrackets] = useState<Bracket[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase
      .from("tax_years")
      .select("*")
      .order("starts", { ascending: false })
      .then(({ data, error }) => {
        if (error) setMsg(error.message);
        setYears((data ?? []) as Year[]);
      });
    supabase
      .from("tax_brackets")
      .select("*")
      .order("over_amount")
      .then(({ data }) => setBrackets((data ?? []) as Bracket[]));
  }, []);

  return (
    <div>
      <h2>Tax tables</h2>
      <p style={{ maxWidth: 520 }}>
        These come from SARS. A new tax year starts every 1 March, and its table has to be added
        before payroll can be run for it.
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {years.map((y) => (
        <div key={y.label} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 10 }}>
          <b>Tax year {y.label}</b> ({y.starts} to {y.ends})
          <br />
          Rebates: primary R{num(y.primary_rebate)}, 65+ R{num(y.secondary_rebate)}, 75+ R{num(y.tertiary_rebate)}
          <br />
          Medical credit per month: member R{num(y.medical_credit_member)}, first dependant R
          {num(y.medical_credit_first_dependant)}, each additional R{num(y.medical_credit_additional)}
          <br />
          Retirement deduction limit: {Number(y.retirement_rate) * 100}% of income, up to R
          {num(y.retirement_annual_cap)} a year
          <div style={{ marginTop: 8 }}>
            {brackets
              .filter((b) => b.tax_year === y.label)
              .map((b) => (
                <div key={b.over_amount}>
                  Above R{num(b.over_amount)}: R{num(b.base_tax)} + {Math.round(Number(b.rate) * 100)}% of the amount over R
                  {num(b.over_amount)}
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function EmployeeTax() {
  const [emps, setEmps] = useState<EmpRow[]>([]);
  const [sel, setSel] = useState("");
  const [dob, setDob] = useState("");
  const [members, setMembers] = useState("0");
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
    if (!id) {
      setDob("");
      setMembers("0");
      return;
    }
    const { data } = await supabase
      .from("employee_tax_details")
      .select("date_of_birth, medical_members")
      .eq("employee_id", Number(id))
      .maybeSingle();
    setDob(data?.date_of_birth ?? "");
    setMembers(String(data?.medical_members ?? 0));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    setOk("");
    const { error } = await supabase.from("employee_tax_details").upsert({
      employee_id: Number(sel),
      date_of_birth: dob || null,
      medical_members: Number(members),
    });
    if (error) setMsg(error.message);
    else setOk("Tax details saved.");
  }

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Employee tax details</h2>
      <p style={{ maxWidth: 520 }}>
        Age decides the rebates (65+ and 75+). Medical aid members (the employee plus dependants) decide the medical
        tax credit. Without these, SiteRoll assumes under 65 and no medical aid.
      </p>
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
          <label>
            Date of birth <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </label>
          <label>
            Medical aid members (employee plus dependants, 0 if none)
            <input
              type="number"
              min={0}
              step={1}
              value={members}
              onChange={(e) => setMembers(e.target.value)}
              style={{ padding: 8, marginLeft: 8, width: 80 }}
            />
          </label>
          <button type="submit" style={{ padding: 10 }}>Save tax details</button>
          {msg && <p style={{ color: "crimson" }}>{msg}</p>}
          {ok && <p style={{ color: "green" }}>{ok}</p>}
        </form>
      )}
    </div>
  );
}

export default function TaxSetup() {
  return (
    <div>
      <Tables />
      <EmployeeTax />
    </div>
  );
}
