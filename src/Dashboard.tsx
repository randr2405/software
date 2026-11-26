import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import Leave from "./Leave";
import Approvals from "./Approvals";
import Employees from "./Employees";
import EditStaff from "./EditStaff";
import PayrollSetup from "./PayrollSetup";
import TimeTracking from "./TimeTracking";
import PayItems from "./PayItems";
import Payroll from "./Payroll";
import TaxSetup from "./TaxSetup";
import MyPayslips from "./MyPayslips";
import Payments from "./Payments";
import Emp201 from "./Emp201";
import Emp501 from "./Emp501";
import Reports from "./Reports";
import Holidays from "./Holidays";
import Leavers from "./Leavers";
import Corrections from "./Corrections";
import OpeningBalances from "./OpeningBalances";
import UifDeclaration from "./UifDeclaration";
import ChangeReview from "./ChangeReview";
import { SecurityTab } from "./Mfa";
import ChangePassword from "./Password";

type Me = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
};

type Tab =
  | "home"
  | "leave"
  | "time"
  | "payslips"
  | "approvals"
  | "employees"
  | "edit"
  | "setup"
  | "items"
  | "tax"
  | "payroll"
  | "payments"
  | "emp201"
  | "emp501"
  | "reports"
  | "holidays"
  | "leavers"
  | "corrections"
  | "opening"
  | "uif"
  | "changes"
  | "security";

export default function Dashboard({ session }: { session: Session }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("home");

  useEffect(() => {
    supabase
      .from("employees")
      .select("id, employee_number, first_name, last_name, email, role")
      .eq("user_id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setMe(data);
      });
  }, [session.user.id]);

  const canApprove = !!me && ["admin", "hr", "manager"].includes(me.role);
  const canManage = !!me && ["admin", "hr"].includes(me.role);
  const isAdmin = !!me && me.role === "admin";

  const tabButton = (t: Tab, label: string) => (
    <button onClick={() => setTab(t)} disabled={tab === t}>{label}</button>
  );

  return (
    <div style={{ maxWidth: 900, margin: "40px auto", fontFamily: "sans-serif", padding: 16 }}>
      <h1>SiteRoll</h1>
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {tabButton("home", "Home")}
        {tabButton("leave", "Leave")}
        {tabButton("time", "Time")}
        {tabButton("payslips", "Payslips")}
        {canApprove && tabButton("approvals", "Approvals")}
        {canManage && tabButton("employees", "Employees")}
        {canManage && tabButton("edit", "Edit staff")}
        {canManage && tabButton("setup", "Payroll setup")}
        {canManage && tabButton("items", "Pay items")}
        {canManage && tabButton("tax", "Tax")}
        {canManage && tabButton("payroll", "Payroll")}
        {isAdmin && tabButton("payments", "Payments")}
        {canManage && tabButton("emp201", "EMP201")}
        {canManage && tabButton("emp501", "EMP501")}
        {canManage && tabButton("reports", "Reports")}
        {canManage && tabButton("holidays", "Holidays")}
        {canManage && tabButton("leavers", "Leavers")}
        {canManage && tabButton("corrections", "Corrections")}
        {isAdmin && tabButton("opening", "Opening balances")}
        {isAdmin && tabButton("uif", "UIF declaration")}
        {isAdmin && tabButton("changes", "Change review")}
        {tabButton("security", "Security")}
        <button onClick={() => supabase.auth.signOut()} style={{ marginLeft: "auto" }}>Sign out</button>
      </div>

      {error && <p style={{ color: "crimson" }}>Could not load your record: {error}</p>}

      {tab === "home" && me && (
        <p>
          Signed in as <b>{me.first_name} {me.last_name}</b> ({me.email})<br />
          Employee number: {me.employee_number}<br />
          Role: {me.role}
        </p>
      )}
      {tab === "leave" && me && <Leave meId={me.id} />}
      {tab === "time" && me && <TimeTracking meId={me.id} role={me.role} />}
      {tab === "payslips" && me && <MyPayslips meId={me.id} />}
      {tab === "approvals" && me && canApprove && <Approvals meId={me.id} />}
      {tab === "employees" && me && canManage && <Employees myRole={me.role} />}
      {tab === "edit" && me && canManage && <EditStaff myRole={me.role} />}
      {tab === "setup" && me && canManage && <PayrollSetup isAdmin={isAdmin} />}
      {tab === "items" && me && canManage && <PayItems />}
      {tab === "tax" && me && canManage && <TaxSetup />}
      {tab === "payroll" && me && canManage && <Payroll isAdmin={isAdmin} />}
      {tab === "payments" && me && isAdmin && <Payments />}
      {tab === "emp201" && me && canManage && <Emp201 isAdmin={isAdmin} />}
      {tab === "emp501" && me && canManage && <Emp501 isAdmin={isAdmin} />}
      {tab === "reports" && me && canManage && <Reports />}
      {tab === "holidays" && me && canManage && <Holidays />}
      {tab === "leavers" && me && canManage && <Leavers />}
      {tab === "corrections" && me && canManage && <Corrections isAdmin={isAdmin} />}
      {tab === "opening" && me && isAdmin && <OpeningBalances />}
      {tab === "uif" && me && isAdmin && <UifDeclaration />}
      {tab === "changes" && me && isAdmin && <ChangeReview />}
      {tab === "security" && me && (<><SecurityTab role={me.role} /><ChangePassword /></>)}
    </div>
  );
}







