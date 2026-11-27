import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";
import Balances from "./Balances";

type LeaveType = { id: number; name: string; requires_document: boolean; document_rule: string };
type Doc = { id: number; original_file_name: string; storage_path: string };
type Req = {
  id: number;
  start_date: string;
  end_date: string;
  days: number;
  status: string;
  reason: string | null;
  decision_note: string | null;
  leave_types: { name: string } | null;
  leave_documents: Doc[];
};

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/jpeg", "image/png"];
const today = () => new Date().toLocaleDateString("en-CA");

function fileProblem(f: File): string {
  if (!ALLOWED.includes(f.type)) return "Only PDF, JPG or PNG files are allowed.";
  if (f.size > MAX_BYTES) return "The file is too big. The limit is 5 MB.";
  return "";
}

export default function Leave({ meId }: { meId: number }) {
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [typeId, setTypeId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [days, setDays] = useState(0);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [extra, setExtra] = useState<Record<number, File | null>>({});
  const [extraKey, setExtraKey] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const selected = types.find((t) => t.id === Number(typeId));

  async function load() {
    const t = await supabase
      .from("leave_types")
      .select("id, name, requires_document, document_rule")
      .order("name");
    setTypes((t.data ?? []) as LeaveType[]);

    const r = await supabase
      .from("leave_requests")
      .select(
        "id, start_date, end_date, days, status, reason, decision_note, leave_types(name), leave_documents(id, original_file_name, storage_path)"
      )
      .eq("employee_id", meId)
      .order("created_at", { ascending: false });
    setRequests((r.data ?? []) as unknown as Req[]);
    setTick((x) => x + 1);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  useEffect(() => {
    if (!start || !end || end < start) {
      setDays(0);
      return;
    }
    let cancelled = false;
    supabase.rpc("my_working_days", { p_start: start, p_end: end }).then(({ data }) => {
      if (!cancelled) setDays(Number(data ?? 0));
    });
    return () => {
      cancelled = true;
    };
  }, [start, end]);

  async function uploadDoc(requestId: number, f: File): Promise<string> {
    const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${meId}/${requestId}/${Date.now()}_${safe}`;
    const up = await supabase.storage.from("leave-documents").upload(path, f, { contentType: f.type });
    if (up.error) return "The document failed to upload: " + up.error.message;
    const doc = await supabase.from("leave_documents").insert({
      leave_request_id: requestId,
      original_file_name: f.name,
      storage_path: path,
      content_type: f.type,
      size_bytes: f.size,
    });
    if (doc.error) return "The document uploaded but could not be linked: " + doc.error.message;
    return "";
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    if (!selected) return setMsg("Please choose a leave type.");
    if (days <= 0) return setMsg("Those dates contain no working days.");
    if (selected.document_rule === "by_type" && selected.requires_document && !file)
      return setMsg(selected.name + " needs a supporting document attached.");
    if (file) {
      const p = fileProblem(file);
      if (p) return setMsg(p);
    }

    setBusy(true);
    const ins = await supabase
      .from("leave_requests")
      .insert({
        employee_id: meId,
        leave_type_id: selected.id,
        start_date: start,
        end_date: end,
        days,
        reason: reason || null,
      })
      .select("id")
      .single();

    if (ins.error || !ins.data) {
      setBusy(false);
      return setMsg("Could not save the request: " + (ins.error?.message ?? ""));
    }

    if (file) {
      const problem = await uploadDoc(ins.data.id, file);
      if (problem) setMsg("Request saved. " + problem);
    }

    setBusy(false);
    setTypeId("");
    setStart("");
    setEnd("");
    setReason("");
    setFile(null);
    setFileKey((k) => k + 1);
    load();
  }

  async function attach(r: Req) {
    setMsg("");
    const f = extra[r.id];
    if (!f) return setMsg("Choose a file first.");
    const p = fileProblem(f);
    if (p) return setMsg(p);
    setBusy(true);
    const problem = await uploadDoc(r.id, f);
    setBusy(false);
    if (problem) return setMsg(problem);
    setExtra({});
    setExtraKey((k) => k + 1);
    load();
  }

  async function cancel(r: Req) {
    setMsg("");
    if (!window.confirm("Cancel this leave request?")) return;
    const { error } = await supabase.rpc("cancel_leave", { req_id: r.id });
    if (error) return setMsg(error.message);
    load();
  }

  async function openDoc(path: string) {
    const { data, error } = await supabase.storage.from("leave-documents").createSignedUrl(path, 60);
    if (error || !data) return setMsg("Could not open the document: " + (error?.message ?? ""));
    window.open(data.signedUrl, "_blank");
  }

  const canCancel = (r: Req) =>
    r.status === "pending" || r.status === "awaiting_document" || (r.status === "approved" && r.start_date > today());
  const canAttach = (r: Req) => r.status === "pending" || r.status === "awaiting_document" || r.status === "approved";

  return (
    <div>
      <Balances meId={meId} refreshKey={tick} />

      <h2>Request leave</h2>
      <form onSubmit={submit} style={{ display: "grid", gap: 10, maxWidth: 420 }}>
        <select value={typeId} onChange={(e) => setTypeId(e.target.value)} required style={{ padding: 8 }}>
          <option value="">Leave type...</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <label>
          From <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        </label>
        <label>
          To <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} required />
        </label>
        <div>Working days (your days off and public holidays are not counted): <b>{days}</b></div>
        <textarea
          placeholder="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          style={{ padding: 8 }}
        />
        {selected?.document_rule === "bcea_sick" && (
          <small>
            A medical certificate is needed if you are off for more than 2 working days, or if this is your third sick absence
            within 8 weeks. You can attach it now or add it later.
          </small>
        )}
        <label>
          Supporting document{" "}
          {selected?.document_rule === "by_type" && selected.requires_document ? "(required)" : "(optional)"}
          <br />
          <input
            key={fileKey}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <button type="submit" disabled={busy} style={{ padding: 10 }}>
          {busy ? "Working..." : "Submit request"}
        </button>
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      </form>

      <h2 style={{ marginTop: 32 }}>My leave requests</h2>
      {requests.length === 0 && <p>No requests yet.</p>}
      {requests.map((r) => (
        <div key={r.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          <b>{r.leave_types?.name}</b>: {r.start_date} to {r.end_date} ({r.days} days)
          <br />
          <span className={"badge badge-" + r.status}>{r.status.replace("_", " ")}</span>
          {r.decision_note && (<><br />{r.decision_note}</>)}
          {r.reason && (<><br />Reason: {r.reason}</>)}
          {r.leave_documents.map((d) => (
            <div key={d.id}>
              <button onClick={() => openDoc(d.storage_path)} style={{ marginTop: 6 }}>
                View: {d.original_file_name}
              </button>
            </div>
          ))}
          {canAttach(r) && (
            <div style={{ marginTop: 8 }}>
              <input
                key={extraKey + "-" + r.id}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setExtra({ ...extra, [r.id]: e.target.files?.[0] ?? null })}
              />{" "}
              <button onClick={() => attach(r)} disabled={busy}>Add document</button>
            </div>
          )}
          {canCancel(r) && (
            <div style={{ marginTop: 6 }}>
              <button onClick={() => cancel(r)}>Cancel request</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}


