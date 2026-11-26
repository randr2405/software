import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

type Job = { id: number; code: string; name: string; is_active: boolean };
type Entry = {
  id: number;
  work_date: string;
  hours: number;
  notes: string | null;
  status: string;
  jobs: { code: string; name: string } | null;
};
type Pending = Entry & {
  employee_id: number;
  employees: { first_name: string; last_name: string } | null;
};
type ReportRow = {
  job_code: string;
  job_name: string;
  employee_id: number;
  employee_name: string;
  approved_hours: number;
  submitted_hours: number;
};

const today = () => new Date().toLocaleDateString("en-CA");
const fmt = (v: number) => Number(v).toFixed(2).replace(/\.?0+$/, "");

function LogTime({ meId }: { meId: number }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [jobId, setJobId] = useState("");
  const [date, setDate] = useState(today());
  const [hours, setHours] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const j = await supabase
      .from("jobs")
      .select("id, code, name, is_active")
      .eq("is_active", true)
      .order("code");
    setJobs((j.data ?? []) as Job[]);
    const e = await supabase
      .from("time_entries")
      .select("id, work_date, hours, notes, status, jobs(code, name)")
      .eq("employee_id", meId)
      .order("work_date", { ascending: false })
      .order("id", { ascending: false })
      .limit(30);
    setEntries((e.data ?? []) as unknown as Entry[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.from("time_entries").insert({
      employee_id: meId,
      job_id: Number(jobId),
      work_date: date,
      hours: Number(hours),
      notes: notes.trim() || null,
    });
    if (error) return setMsg(error.message);
    setHours("");
    setNotes("");
    load();
  }

  async function remove(id: number) {
    setMsg("");
    const { error } = await supabase.from("time_entries").delete().eq("id", id);
    if (error) setMsg(error.message);
    load();
  }

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const since = weekAgo.toLocaleDateString("en-CA");
  const last7 = entries
    .filter((x) => x.work_date >= since && x.status !== "rejected")
    .reduce((s, x) => s + Number(x.hours), 0);

  return (
    <div>
      <h2>Log time</h2>
      <form onSubmit={add} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
        <select value={jobId} onChange={(e) => setJobId(e.target.value)} required style={{ padding: 8 }}>
          <option value="">Job...</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>{j.code} - {j.name}</option>
          ))}
        </select>
        <label>
          Date <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <input type="number" step="0.25" min="0.25" max="24" placeholder="Hours (e.g. 7.5)" value={hours} onChange={(e) => setHours(e.target.value)} required style={{ padding: 8 }} />
        <input placeholder="What did you work on? (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ padding: 8 }} />
        <button type="submit" style={{ padding: 10 }}>Add hours</button>
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      </form>

      <h3 style={{ marginTop: 24 }}>My recent entries</h3>
      <p>Hours in the last 7 days: <b>{fmt(last7)}</b></p>
      {entries.length === 0 && <p>No entries yet.</p>}
      {entries.map((x) => (
        <div key={x.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 8, marginBottom: 6 }}>
          {x.work_date}: <b>{fmt(x.hours)} h</b> on {x.jobs?.code} - {x.jobs?.name}
          <br />
          Status: {x.status}
          {x.notes && (<><br />{x.notes}</>)}
          {x.status === "submitted" && (
            <div><button onClick={() => remove(x.id)} style={{ marginTop: 4 }}>Delete</button></div>
          )}
        </div>
      ))}
    </div>
  );
}

function TimeApprovals({ meId }: { meId: number }) {
  const [rows, setRows] = useState<Pending[]>([]);
  const [msg, setMsg] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("time_entries")
      .select("id, employee_id, work_date, hours, notes, status, employees!employee_id(first_name, last_name), jobs(code, name)")
      .eq("status", "submitted")
      .neq("employee_id", meId)
      .order("work_date");
    if (error) setMsg(error.message);
    setRows((data ?? []) as unknown as Pending[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  async function decide(ids: number[], approve: boolean) {
    setMsg("");
    const { error } = await supabase.rpc("decide_time_entries", { entry_ids: ids, approve });
    if (error) setMsg(error.message);
    load();
  }

  const groups: Record<number, Pending[]> = {};
  rows.forEach((r) => {
    (groups[r.employee_id] = groups[r.employee_id] ?? []).push(r);
  });

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Hours to approve</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {rows.length === 0 && <p>Nothing waiting for you.</p>}
      {Object.entries(groups).map(([empId, list]) => {
        const total = list.reduce((s, x) => s + Number(x.hours), 0);
        const ids = list.map((x) => x.id);
        const who = list[0].employees;
        return (
          <div key={empId} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 10 }}>
            <b>{who?.first_name} {who?.last_name}</b>: {fmt(total)} hours waiting
            {list.map((x) => (
              <div key={x.id}>
                {x.work_date}: {fmt(x.hours)} h on {x.jobs?.code}{x.notes ? " (" + x.notes + ")" : ""}
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button onClick={() => decide(ids, true)}>Approve all</button>
              <button onClick={() => decide(ids, false)}>Reject all</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TimeReport() {
  const [from, setFrom] = useState(today().slice(0, 8) + "01");
  const [to, setTo] = useState(today());
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [msg, setMsg] = useState("");
  const [ran, setRan] = useState(false);

  async function run() {
    setMsg("");
    const { data, error } = await supabase.rpc("time_report", { from_date: from, to_date: to });
    if (error) setMsg(error.message);
    setRows((data ?? []) as ReportRow[]);
    setRan(true);
  }

  const byJob: Record<string, { name: string; a: number; s: number }> = {};
  const byPerson: Record<string, { a: number; s: number }> = {};
  rows.forEach((r) => {
    const j = (byJob[r.job_code] = byJob[r.job_code] ?? { name: r.job_name, a: 0, s: 0 });
    j.a += Number(r.approved_hours);
    j.s += Number(r.submitted_hours);
    const p = (byPerson[r.employee_name] = byPerson[r.employee_name] ?? { a: 0, s: 0 });
    p.a += Number(r.approved_hours);
    p.s += Number(r.submitted_hours);
  });

  function download() {
    const lines = ["Job code,Job name,Employee,Approved hours,Submitted (not yet approved) hours"];
    rows.forEach((r) =>
      lines.push(
        [r.job_code, '"' + r.job_name.replace(/"/g, '""') + '"', '"' + r.employee_name + '"', r.approved_hours, r.submitted_hours].join(",")
      )
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hours_" + from + "_to_" + to + ".csv";
    a.click();
  }

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Hours report</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button onClick={run}>Run report</button>
        {rows.length > 0 && <button onClick={download}>Download CSV</button>}
      </div>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {ran && rows.length === 0 && !msg && <p>No hours in that period.</p>}
      {rows.length > 0 && (
        <>
          <h3>By job</h3>
          {Object.entries(byJob).map(([code, v]) => (
            <div key={code}>{code} - {v.name}: <b>{fmt(v.a)}</b> approved, {fmt(v.s)} waiting</div>
          ))}
          <h3>By person</h3>
          {Object.entries(byPerson).map(([name, v]) => (
            <div key={name}>{name}: <b>{fmt(v.a)}</b> approved, {fmt(v.s)} waiting</div>
          ))}
        </>
      )}
    </div>
  );
}

function JobsAdmin() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const { data } = await supabase.from("jobs").select("id, code, name, is_active").order("code");
    setJobs((data ?? []) as Job[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.from("jobs").insert({ code: code.trim().toUpperCase(), name: name.trim() });
    if (error) return setMsg(error.message);
    setCode("");
    setName("");
    load();
  }

  async function toggle(j: Job) {
    const { error } = await supabase.from("jobs").update({ is_active: !j.is_active }).eq("id", j.id);
    if (error) setMsg(error.message);
    load();
  }

  return (
    <div>
      <h2 style={{ marginTop: 32 }}>Manage jobs</h2>
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input placeholder="Code (e.g. J101)" value={code} onChange={(e) => setCode(e.target.value)} required style={{ padding: 8, width: 120 }} />
        <input placeholder="Job name" value={name} onChange={(e) => setName(e.target.value)} required style={{ padding: 8, flex: 1 }} />
        <button type="submit">Add job</button>
      </form>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {jobs.map((j) => (
        <div key={j.id} style={{ marginTop: 6 }}>
          {j.code} - {j.name} {j.is_active ? "" : "(inactive)"}{" "}
          <button onClick={() => toggle(j)}>{j.is_active ? "Deactivate" : "Activate"}</button>
        </div>
      ))}
    </div>
  );
}

export default function TimeTracking({ meId, role }: { meId: number; role: string }) {
  const canApprove = ["admin", "hr", "manager"].includes(role);
  const canManage = ["admin", "hr"].includes(role);
  return (
    <div>
      <LogTime meId={meId} />
      {canApprove && <TimeApprovals meId={meId} />}
      <TimeReport />
      {canManage && <JobsAdmin />}
    </div>
  );
}
