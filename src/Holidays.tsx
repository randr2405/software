import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type H = { holiday_date: string; name: string };

export default function Holidays() {
  const [rows, setRows] = useState<H[]>([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("public_holidays")
      .select("holiday_date, name")
      .order("holiday_date");
    if (error) setMsg(error.message);
    setRows((data ?? []) as H[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.from("public_holidays").insert({ holiday_date: date, name: name.trim() });
    if (error) return setMsg(error.message);
    setDate("");
    setName("");
    load();
  }

  async function remove(d: string) {
    setMsg("");
    if (!window.confirm("Remove " + d + "?")) return;
    const { error } = await supabase.from("public_holidays").delete().eq("holiday_date", d);
    if (error) setMsg(error.message);
    load();
  }

  const day = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-ZA", { weekday: "short" });

  return (
    <div>
      <h2>Public holidays</h2>
      <p style={{ maxWidth: 580 }}>
        Leave requests skip these days, and hourly employees are paid for them. When a holiday falls on a Sunday, the
        Monday after it is also a public holiday, and the President can declare extra once-off days. Check the government
        list each year and add or correct dates here.
      </p>
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required style={{ padding: 6, flex: 1 }} />
        <button type="submit">Add holiday</button>
      </form>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {rows.map((h) => (
        <div key={h.holiday_date} style={{ borderBottom: "1px solid #ddd", padding: "4px 0" }}>
          {h.holiday_date} ({day(h.holiday_date)}): {h.name}{" "}
          <button onClick={() => remove(h.holiday_date)}>Remove</button>
        </div>
      ))}
    </div>
  );
}
