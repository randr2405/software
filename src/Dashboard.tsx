import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import Home from "./Home";
import Leave from "./Leave";
import Approvals from "./Approvals";
import Employees from "./Employees";
import EditStaff from "./EditStaff";
import Leavers from "./Leavers";
import PayrollSetup from "./PayrollSetup";
import TimeTracking from "./TimeTracking";
import PayItems from "./PayItems";
import Payroll from "./Payroll";
import Corrections from "./Corrections";
import TaxSetup from "./TaxSetup";
import Holidays from "./Holidays";
import MyPayslips from "./MyPayslips";
import Payments from "./Payments";
import Emp201 from "./Emp201";
import Emp501 from "./Emp501";
import UifDeclaration from "./UifDeclaration";
import OpeningBalances from "./OpeningBalances";
import Reports from "./Reports";
import ChangeReview from "./ChangeReview";
import ChangePassword from "./Password";
import { SecurityTab } from "./Mfa";

type Me = {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
};
type Role = "employee" | "manager" | "hr" | "admin";
type NavItem = { id: string; label: string; roles: Role[] };
type Group = { title: string; items: NavItem[] };
type IconName = "home" | "leave" | "time" | "payslips" | "menu";

const ALL: Role[] = ["employee", "manager", "hr", "admin"];
const APPROVERS: Role[] = ["manager", "hr", "admin"];
const MANAGERS: Role[] = ["hr", "admin"];
const ADMIN: Role[] = ["admin"];

const GROUPS: Group[] = [
  {
    title: "My work",
    items: [
      { id: "home", label: "Home", roles: ALL },
      { id: "leave", label: "Leave", roles: ALL },
      { id: "time", label: "Time", roles: ALL },
      { id: "payslips", label: "Payslips", roles: ALL },
    ],
  },
  { title: "Team", items: [{ id: "approvals", label: "Approvals", roles: APPROVERS }] },
  {
    title: "People",
    items: [
      { id: "employees", label: "Employees", roles: MANAGERS },
      { id: "edit", label: "Edit staff", roles: MANAGERS },
      { id: "leavers", label: "Leavers", roles: MANAGERS },
    ],
  },
  {
    title: "Payroll",
    items: [
      { id: "setup", label: "Payroll setup", roles: MANAGERS },
      { id: "items", label: "Pay items", roles: MANAGERS },
      { id: "payroll", label: "Payroll", roles: MANAGERS },
      { id: "corrections", label: "Corrections", roles: MANAGERS },
      { id: "tax", label: "Tax", roles: MANAGERS },
      { id: "holidays", label: "Holidays", roles: MANAGERS },
    ],
  },
  {
    title: "Filing and payments",
    items: [
      { id: "payments", label: "Payments", roles: ADMIN },
      { id: "emp201", label: "EMP201", roles: MANAGERS },
      { id: "emp501", label: "EMP501", roles: MANAGERS },
      { id: "uif", label: "UIF declaration", roles: ADMIN },
      { id: "opening", label: "Opening balances", roles: ADMIN },
    ],
  },
  {
    title: "Reports",
    items: [
      { id: "reports", label: "Reports", roles: MANAGERS },
      { id: "changes", label: "Change review", roles: ADMIN },
    ],
  },
  { title: "Account", items: [{ id: "security", label: "Security", roles: ALL }] },
];

const QUICK: { id: string; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "leave", label: "Leave", icon: "leave" },
  { id: "time", label: "Time", icon: "time" },
  { id: "payslips", label: "Payslips", icon: "payslips" },
];

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string[]> = {
    home: ["M3 11l9-8 9 8", "M5 10v10h14V10"],
    leave: ["M3 6h18v15H3z", "M16 2v4M8 2v4M3 10h18"],
    time: ["M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z", "M12 7v5l3 2"],
    payslips: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6M9 12h6"],
    menu: ["M4 6h16M4 12h16M4 18h16"],
  };
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function Page({ id, me, go }: { id: string; me: Me; go: (id: string) => void }): ReactNode {
  const isAdmin = me.role === "admin";
  switch (id) {
    case "home":
      return <Home me={me} go={go} />;
    case "leave":
      return <Leave meId={me.id} />;
    case "time":
      return <TimeTracking meId={me.id} role={me.role} />;
    case "payslips":
      return <MyPayslips meId={me.id} />;
    case "approvals":
      return <Approvals meId={me.id} />;
    case "employees":
      return <Employees myRole={me.role} />;
    case "edit":
      return <EditStaff myRole={me.role} />;
    case "leavers":
      return <Leavers />;
    case "setup":
      return <PayrollSetup isAdmin={isAdmin} />;
    case "items":
      return <PayItems />;
    case "payroll":
      return <Payroll isAdmin={isAdmin} />;
    case "corrections":
      return <Corrections isAdmin={isAdmin} />;
    case "tax":
      return <TaxSetup />;
    case "holidays":
      return <Holidays />;
    case "payments":
      return <Payments />;
    case "emp201":
      return <Emp201 isAdmin={isAdmin} />;
    case "emp501":
      return <Emp501 isAdmin={isAdmin} />;
    case "uif":
      return <UifDeclaration />;
    case "opening":
      return <OpeningBalances />;
    case "reports":
      return <Reports />;
    case "changes":
      return <ChangeReview />;
    case "security":
      return (
        <>
          <SecurityTab role={me.role} />
          <ChangePassword />
        </>
      );
    default:
      return null;
  }
}

export default function Dashboard({ session }: { session: Session }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("home");
  const [open, setOpen] = useState(false);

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

  function go(id: string) {
    setTab(id);
    setOpen(false);
    window.scrollTo({ top: 0 });
  }

  if (error) {
    return (
      <div className="auth-bg">
        <div className="auth-card">
          <h2>Could not load your record</h2>
          <div className="alert alert-error">{error}</div>
          <button onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
    );
  }
  if (!me) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    );
  }

  const role = me.role as Role;
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter(
    (g) => g.items.length > 0
  );
  const all = groups.flatMap((g) => g.items);
  const current = all.find((i) => i.id === tab) ?? all[0];

  return (
    <div className="shell">
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={"sidebar" + (open ? " open" : "")}>
        <div className="brand">
          <span className="brand-mark">S</span>
          <span>SiteRoll</span>
        </div>
        {groups.map((g) => (
          <div className="nav-group" key={g.title}>
            <div className="nav-title">{g.title}</div>
            {g.items.map((i) => (
              <button
                key={i.id}
                className={"nav-item" + (i.id === current.id ? " active" : "")}
                onClick={() => go(i.id)}
              >
                {i.label}
              </button>
            ))}
          </div>
        ))}
        <div className="side-foot">
          <div className="who">
            <b>{me.first_name} {me.last_name}</b>
            <small>{me.role}</small>
          </div>
          <button className="signout" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Icon name="menu" />
          </button>
          <span className="topbar-title">{current.label}</span>
        </header>
        <main className="content" key={current.id}>
          <Page id={current.id} me={me} go={go} />
        </main>
      </div>

      <nav className="bottomnav">
        {QUICK.map((q) => (
          <button
            key={q.id}
            className={"bn-item" + (current.id === q.id ? " active" : "")}
            onClick={() => go(q.id)}
          >
            <Icon name={q.icon} />
            <span>{q.label}</span>
          </button>
        ))}
        <button className="bn-item" onClick={() => setOpen(true)}>
          <Icon name="menu" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
