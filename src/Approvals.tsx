import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Doc = { id: number; original_file_name: string; storage_path: string };
type Row = {
  id: number;
  start_date: string;
  end_date: string;
  days: number;
  status: string;
  reason: string | null;
  decision_note: string | null;
  employees: { first_name: string; last_name: string } | null;
  leave_types: { name: string } | null;
  leave_documents: Doc[];
};

export default function Approvals({ meId }: { meId: number }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("leave_requests")
      .select(
        "id, start_date, end_date, days, status, reason, decision_note, employees!employee_id(first_name, last_name), leave_types(name), leave_documents(id, original_file_name, storage_path)"
      )
      .in("status", ["pending", "awaiting_document"])
      .neq("employee_id", meId)
      .order("start_date");
    if (error) setMsg(error.message);
    setRows((data ?? []) as unknown as Row[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  async function decide(id: number, approve: boolean) {
    setMsg("");
    const { error } = await supabase.rpc("decide_leave", {
      req_id: id,
      approve,
      note: notes[id] ?? "",
    });
    if (error) setMsg(error.message);
    load();
  }

  async function openDoc(path: string) {
    const { data, error } = await supabase.storage
      .from("leave-documents")
      .createSignedUrl(path, 60);
    if (error || !data) return setMsg("Could not open the document: " + (error?.message ?? ""));
    window.open(data.signedUrl, "_blank");
  }

  return (
    <div>
      <h2>Leave to approve</h2>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {rows.length === 0 && <p>Nothing waiting for you.</p>}
      {rows.map((r) => (
        <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 10 }}>
          <b>{r.employees?.first_name} {r.employees?.last_name}</b>: {r.leave_types?.name}
          <br />
          {r.start_date} to {r.end_date} ({r.days} days)
          <br />
          Status: {r.status.replace("_", " ")}
          {r.decision_note && (<><br />{r.decision_note}</>)}
          {r.reason && (<><br />Reason: {r.reason}</>)}
          {r.leave_documents.map((d) => (
            <div key={d.id}>
              <button onClick={() => openDoc(d.storage_path)} style={{ marginTop: 6 }}>
                View: {d.original_file_name}
              </button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <input
              placeholder="Note (optional)"
              value={notes[r.id] ?? ""}
              onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
              style={{ flex: 1, padding: 6 }}
            />
            <button onClick={() => decide(r.id, true)}>Approve</button>
            <button onClick={() => decide(r.id, false)}>Reject</button>
          </div>
        </div>
      ))}
    </div>
  );
}
