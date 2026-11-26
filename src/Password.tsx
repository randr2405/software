import { useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

const MIN = 12;

function check(p: string, c: string): string {
  if (p.length < MIN) return "The password must be at least " + MIN + " characters long.";
  if (p !== c) return "The two passwords do not match.";
  return "";
}

function NewPasswordForm({ onDone, buttonLabel }: { onDone: () => void; buttonLabel: string }) {
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const problem = check(p, c);
    if (problem) return setMsg(problem);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("reauth") || m.includes("recently")) {
        setMsg("For safety, sign out, sign in again, and then change your password straight away.");
      } else {
        setMsg(error.message);
      }
      return;
    }
    setP("");
    setC("");
    onDone();
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10, maxWidth: 360 }}>
      <small>Use at least {MIN} characters. A few random words together make a strong password.</small>
      <input
        type="password"
        placeholder="New password"
        value={p}
        onChange={(e) => setP(e.target.value)}
        autoComplete="new-password"
        required
        style={{ padding: 10 }}
      />
      <input
        type="password"
        placeholder="Type it again"
        value={c}
        onChange={(e) => setC(e.target.value)}
        autoComplete="new-password"
        required
        style={{ padding: 10 }}
      />
      <button type="submit" disabled={busy} style={{ padding: 10 }}>
        {busy ? "Saving..." : buttonLabel}
      </button>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
    </form>
  );
}

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  return (
    <div style={{ maxWidth: 420, margin: "60px auto", fontFamily: "sans-serif", padding: 16 }}>
      <h1>SiteRoll</h1>
      <h2>Choose a new password</h2>
      <NewPasswordForm onDone={onDone} buttonLabel="Save password" />
    </div>
  );
}

export default function ChangePassword() {
  const [done, setDone] = useState(false);
  return (
    <div style={{ marginTop: 28 }}>
      <h3>Change password</h3>
      {done && <p style={{ color: "green" }}>Your password has been changed.</p>}
      <NewPasswordForm buttonLabel="Change password" onDone={() => setDone(true)} />
    </div>
  );
}
