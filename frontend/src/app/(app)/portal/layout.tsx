import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { dateOnly } from "@/lib/format";
import { cycle, startDate } from "@/lib/cattle";
import { getCattleSafe } from "@/lib/portal-cattle";
import { logout } from "@/app/(app)/auth-actions";
import { TabNav } from "@/components/portal/controls";

export const dynamic = "force-dynamic";

const tabs = [
  { href: "/portal", label: "Overview" },
  { href: "/portal/cattle", label: "My cattle" },
  { href: "/portal/daily", label: "Daily log" },
  { href: "/portal/photos", label: "Weekly photos" },
  { href: "/portal/monthly", label: "Monthly reports" },
  { href: "/portal/health", label: "Health & risk" },
  { href: "/portal/documents", label: "Documents" },
  { href: "/portal/live", label: "Live farm" },
  { href: "/portal/settlement", label: "Settlement" },
  { href: "/portal/investment", label: "My investment" },
  { href: "/portal/updates", label: "Updates" },
  { href: "/portal/support", label: "Support" },
  { href: "/portal/account", label: "Account" },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(["investor"]);
  const data = await getCattleSafe();

  // The banner follows the investor's earliest-started active animal.
  const active = (data?.cattle ?? []).filter((c) => c.status === "active" && startDate(c));
  const lead = active.sort((a, b) => String(startDate(a)).localeCompare(String(startDate(b))))[0];
  const cyc = lead ? cycle(lead) : null;
  const lastUpdate = data
    ? [...data.weights, ...data.logs, ...data.health].map((r) => String(r.date)).sort().pop()
    : undefined;

  return (
    <div className="tp">
      <header className="tp-header">
        <div><b>🌿 TRISHAL GREEN VALLEY</b><small>SMART LIVESTOCK INVESTMENT</small></div>
        <div className="tp-head-right">
          <span>{user.name}</span>
          <Link href="/">Main website ↗</Link>
          <form action={logout}><button type="submit" className="tp-signout">Sign out</button></form>
        </div>
      </header>

      <main className="tp-main">
        <div className="tp-hero">
          <div>
            <small>INVESTOR PORTAL / {user.email}</small>
            <h1>Welcome to your farm, {user.name.split(" ")[0]}.</h1>
            <p>Own. Track. Grow. Earn.</p>
            {cyc
              ? <span className="tp-tag">Current cycle · Day {cyc.day} of {cyc.length}</span>
              : <span className="tp-tag">No feeding cycle recorded yet</span>}
          </div>
          <div className="tp-hero-progress">
            <b>Fattening progress</b>
            <div className="tp-bar"><i style={{ width: `${cyc?.pct ?? 0}%` }} /></div>
            {cyc ? <>{cyc.day} / {cyc.length} days · {cyc.remaining} days remaining</> : "Starts when your animals are recorded"}
            <br /><small>Last farm update: {lastUpdate ? dateOnly(lastUpdate) : "—"}</small>
          </div>
        </div>

        <Suspense fallback={<nav className="tp-tabs" />}>
          <TabNav items={tabs} />
        </Suspense>

        <div className="tp-stack">{children}</div>
      </main>

      <div className="tp-footer">Trishal Green Valley · Trishal, Mymensingh · Investor information is not a guarantee of returns.</div>
    </div>
  );
}
