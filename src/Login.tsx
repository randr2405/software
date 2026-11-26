import { useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";

export default function Login() {
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() =>
    window.location.hash.includes("error_code=otp_expired")
      ? "That link has expired or was already used. Please request a new one."
      : ""
  );
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setError(error.message);
    setBusy(false);
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    setBusy(false);
    if (error) {
      console.error(error);
      setError("The email could not be sent right now. Please try again later or ask your administrator.");
    } else {
      setInfo(
        "If that email address belongs to a SiteRoll account, a reset link is on its way. It can take a few minutes, so check your spam folder too."
      );
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: "80px auto", fontFamily: "sans-serif" }}>
      <h1>SiteRoll</h1>
      {mode === "signin" ? (
        <>
          <p>Sign in to continue</p>
          <form onSubmit={handleLogin} style={{ display: "grid", gap: 12 }}>
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              style={{ padding: 10 }}
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              style={{ padding: 10 }}
            />
            <button type="submit" disabled={busy} style={{ padding: 10 }}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
            {error && <p style={{ color: "crimson" }}>{error}</p>}
          </form>
          <p>
            <button
              onClick={() => {
                setMode("forgot");
                setError("");
                setInfo("");
              }}
              style={{ background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 0 }}
            >
              Forgot password?
            </button>
          </p>
        </>
      ) : (
        <>
          <p>Enter your email and we will send you a link to choose a new password.</p>
          <form onSubmit={handleForgot} style={{ display: "grid", gap: 12 }}>
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              style={{ padding: 10 }}
            />
            <button type="submit" disabled={busy} style={{ padding: 10 }}>
              {busy ? "Sending..." : "Send reset link"}
            </button>
            {error && <p style={{ color: "crimson" }}>{error}</p>}
            {info && <p style={{ color: "green" }}>{info}</p>}
          </form>
          <p>
            <button
              onClick={() => {
                setMode("signin");
                setError("");
                setInfo("");
              }}
              style={{ background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 0 }}
            >
              Back to sign in
            </button>
          </p>
        </>
      )}
    </div>
  );
}
