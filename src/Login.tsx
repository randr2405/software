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

  function switchTo(m: "signin" | "forgot") {
    setMode(m);
    setError("");
    setInfo("");
  }

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="brand-lg">
          <span className="brand-mark">S</span>
          <span>SiteRoll</span>
        </div>
        <p className="muted center">by R&amp;R Site Solutions</p>

        {mode === "signin" ? (
          <>
            <h2>Sign in</h2>
            <form onSubmit={handleLogin} className="stack">
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              {error && <div className="alert alert-error">{error}</div>}
              <button type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
            </form>
            <p className="center">
              <button className="link" onClick={() => switchTo("forgot")}>Forgot password?</button>
            </p>
          </>
        ) : (
          <>
            <h2>Reset your password</h2>
            <p className="muted">Enter your email and we will send you a link to choose a new password.</p>
            <form onSubmit={handleForgot} className="stack">
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </label>
              {error && <div className="alert alert-error">{error}</div>}
              {info && <div className="alert alert-ok">{info}</div>}
              <button type="submit" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button>
            </form>
            <p className="center">
              <button className="link" onClick={() => switchTo("signin")}>Back to sign in</button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
