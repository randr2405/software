import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type Stage = "loading" | "ok" | "verify" | "enroll";
type FactorRow = { id: string; friendly_name?: string; created_at: string };

const box = { maxWidth: 420, margin: "60px auto", fontFamily: "sans-serif", padding: 16 } as const;

export function EnrollPanel({ onDone }: { onDone: () => void }) {
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const list = await supabase.auth.mfa.listFactors();
      for (const f of list.data?.all ?? []) {
        if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "SiteRoll " + Date.now(),
      });
      if (error || !data) return setMsg(error?.message ?? "Could not start the set-up.");
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) return setMsg("That code was not accepted. Check the code and try again.");
    onDone();
  }

  return (
    <div>
      <ol style={{ paddingLeft: 18 }}>
        <li>Install an authenticator app on your phone (for example Microsoft Authenticator or Google Authenticator).</li>
        <li>Scan this picture in the app.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      {qr && <img src={qr} alt="QR code to scan" width={200} height={200} />}
      {secret && (
        <p>
          Can not scan? Type this key into the app instead:
          <br />
          <code style={{ wordBreak: "break-all" }}>{secret}</code>
        </p>
      )}
      <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
        <input
          placeholder="6-digit code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          style={{ padding: 10 }}
        />
        <button type="submit" disabled={!factorId} style={{ padding: 10 }}>Confirm</button>
        {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      </form>
    </div>
  );
}

function VerifyPanel({ onDone }: { onDone: () => void }) {
  const [ids, setIds] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (error) return setMsg(error.message);
      const list = (data?.totp ?? []) as FactorRow[];
      setIds(list.map((f) => f.id));
      if (list.length === 0) setMsg("No authenticator is set up for this login.");
    });
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    for (const id of ids) {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() });
      if (!error) return onDone();
    }
    setMsg("That code was not accepted. Check the code and try again.");
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
      <p>Open your authenticator app and type the current 6-digit code for SiteRoll.</p>
      <input
        placeholder="6-digit code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        autoFocus
        style={{ padding: 10 }}
      />
      <button type="submit" disabled={ids.length === 0} style={{ padding: 10 }}>Continue</button>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
    </form>
  );
}

export default function Secure({ session, children }: { session: Session; children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("loading");
  const [msg, setMsg] = useState("");

  const check = useCallback(async () => {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.error || !aal.data) {
      setMsg(aal.error?.message ?? "Could not check the sign-in security.");
      return;
    }
    if (aal.data.currentLevel === "aal2") return setStage("ok");
    if (aal.data.nextLevel === "aal2") return setStage("verify");
    const me = await supabase.from("employees").select("role").eq("user_id", session.user.id).maybeSingle();
    const role = (me.data as { role: string } | null)?.role;
    setStage(role === "admin" || role === "hr" ? "enroll" : "ok");
  }, [session.user.id]);

  useEffect(() => {
    check();
  }, [check]);

  if (stage === "ok") return <>{children}</>;

  return (
    <div style={box}>
      <h1>SiteRoll</h1>
      {stage === "loading" && !msg && <p>Checking sign-in security...</p>}
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {stage === "verify" && (
        <>
          <h2>Two-step sign-in</h2>
          <VerifyPanel onDone={check} />
        </>
      )}
      {stage === "enroll" && (
        <>
          <h2>Set up two-step sign-in</h2>
          <p>Your role has access to salaries and bank details, so an authenticator app is required.</p>
          <EnrollPanel onDone={check} />
        </>
      )}
      <p style={{ marginTop: 24 }}>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </p>
    </div>
  );
}

export function SecurityTab({ role }: { role: string }) {
  const [factors, setFactors] = useState<FactorRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  const mandatory = role === "admin" || role === "hr";

  async function load() {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return setMsg(error.message);
    setFactors((data?.totp ?? []) as FactorRow[]);
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    setMsg("");
    if (!window.confirm("Remove this device? You will no longer be able to use it to sign in.")) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) return setMsg(error.message);
    load();
  }

  return (
    <div>
      <h2>Security</h2>
      <p>
        Two-step sign-in is <b>{factors.length > 0 ? "ON" : "OFF"}</b>.{" "}
        {mandatory ? "It is required for your role." : "It is optional for your role, but recommended."}
      </p>
      {msg && <p style={{ color: "crimson" }}>{msg}</p>}
      {factors.map((f) => (
        <div key={f.id} style={{ border: "1px solid #ccc", borderRadius: 6, padding: 10, marginBottom: 8 }}>
          Authenticator added {new Date(f.created_at).toLocaleDateString()}
          <div style={{ marginTop: 6 }}>
            <button onClick={() => remove(f.id)} disabled={mandatory && factors.length <= 1}>Remove</button>
            {mandatory && factors.length <= 1 && <small> You need at least one device.</small>}
          </div>
        </div>
      ))}
      {!adding && (
        <button onClick={() => setAdding(true)}>
          {factors.length === 0 ? "Set up an authenticator app" : "Add another device (a backup)"}
        </button>
      )}
      {adding && (
        <EnrollPanel
          onDone={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </div>
  );
}
