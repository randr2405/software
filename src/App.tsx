import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import Login from "./Login";
import Dashboard from "./Dashboard";
import Secure from "./Mfa";
import { NewPasswordScreen } from "./Password";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(() => window.location.hash.includes("type=recovery"));

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  function finishRecovery() {
    window.history.replaceState(null, "", window.location.pathname);
    setRecovering(false);
  }

  if (loading) return <div className="center-screen"><div className="spinner" /></div>;
  if (!session) return <Login />;
  return (
    <Secure session={session}>
      {recovering ? <NewPasswordScreen onDone={finishRecovery} /> : <Dashboard session={session} />}
    </Secure>
  );
}

