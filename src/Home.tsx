import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Me = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
};
type Bal = {
  leave_type_id: number;
  leave_type: string;
  entitlement: number;
  used: number;
  remaining: number;
  cycle_total: number;
};
type LatestRun = { period_start: string; period_end: string; status: string };

const n = (v: number) => Number(v).toFixed(2).replace(/\.?0+$/, "");

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default function Home({ me, go }: { me: Me; go: (id: string) => void }) {
  const canApprove = ["manager", "hr", "admin"].includes(me.role);
  const canManage = ["hr", "admin"].includes(me.role);
  const [bals, setBals] = useState<Bal[]>([]);
  const [mine, setMine] = useState(0);
  const [leaveWait, setLeaveWait] = useState(0);
  const [hoursWait, setHoursWait] = useState(0);
  const [run, setRun] = useState<LatestRun | null>(null);

  useEffect(() => {
    supabase.rpc("leave_balances", { emp_id: me.id }).then(({ data }) => {
      setBals(((data ?? []) as Bal[]).filter((b) => Number(b.cycle_total) > 0));
    });
    supabase
      .from("leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("employee_id", me.id)
      .in("status", ["pending", "awaiting_document"])
      .then(({ count }) => setMine(count ?? 0));
    if (canApprove) {
      supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "awaiting_document"])
        .neq("employee_id", me.id)
        .then(({ count }) => setLeaveWait(count ?? 0));
      supabase
        .from("time_entries")
        .select("id", { count: "exact", head: true })
        .eq("status", "submitted")
        .neq("employee_id", me.id)
        .then(({ count }) => setHoursWait(count ?? 0));
    }
    if (canManage) {
      supabase
        .from("pay_runs")
        .select("period_start, period_end, status")
        .neq("status", "voided")
        .order("period_end", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => setRun((data ?? null) as LatestRun | null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.id]);

  return (
    <div>
      <div className="hero">
        <h2>{greeting()}, {me.first_name}</h2>
        <p>
          {me.employee_number}
          <span className="pill">{me.role}</span>
        </p>
      </div>

      {bals.length > 0 && (
        <div className="tiles">
          {bals.map((b) => {
            const pct =
              Number(b.entitlement) > 0
                ? Math.min(100, Math.round((Number(b.used) / Number(b.entitlement)) * 100))
                : 0;
            return (
              <div key={b.leave_type_id} className="tile">
                <div className="tile-name">{b.leave_type}</div>
                <div className="tile-num">
                  {n(b.remaining)} <span>days available</span>
                </div>
                <div className="bar"><span style={{ width: pct + "%" }} /></div>
                <small>
                  Taken {n(b.used)} of {n(b.entitlement)} built up so far
                </small>
              </div>
            );
          })}
        </div>
      )}

      <h3>Quick actions</h3>
      <div className="actions">
        <button className="btn-primary" onClick={() => go("leave")}>Request leave</button>
        <button onClick={() => go("time")}>Log hours</button>
        <button onClick={() => go("payslips")}>My payslips</button>
      </div>

      {mine > 0 && (
        <div className="alert alert-info">
          <span>You have {mine} leave request(s) waiting for a decision or a document.</span>
          <button onClick={() => go("leave")}>View</button>
        </div>
      )}

      {canApprove && (
        <>
          <h3>Waiting for you</h3>
          {leaveWait + hoursWait === 0 ? (
            <p className="muted">Nothing is waiting for your approval.</p>
          ) : (
            <div className="alert alert-warn">
              <span>
                {leaveWait > 0 && leaveWait + " leave request(s)"}
                {leaveWait > 0 && hoursWait > 0 && " and "}
                {hoursWait > 0 && hoursWait + " hours entr" + (hoursWait === 1 ? "y" : "ies")}
              </span>
              <button onClick={() => go("approvals")}>Review</button>
            </div>
          )}
        </>
      )}

      {canManage && (
        <>
          <h3>Payroll</h3>
          <div className="alert alert-info">
            <span>
              {run ? (
                <>
                  Latest pay run: {run.period_start} to {run.period_end}{" "}
                  <span className={"badge badge-" + run.status}>{run.status}</span>
                </>
              ) : (
                "No pay run has been created yet."
              )}
            </span>
            <button onClick={() => go("payroll")}>Open payroll</button>
          </div>
        </>
      )}
    </div>
  );
}
