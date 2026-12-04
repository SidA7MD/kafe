import Link from "next/link";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { CommandPalette, SearchTrigger } from "@/components/kafe/CommandPalette";
import { CupMeter } from "@/components/kafe/CupMeter";
import { LiveRefresh } from "@/components/kafe/LiveRefresh";
import { Logo } from "@/components/kafe/Logo";
import { ThemeToggle } from "@/components/kafe/ThemeToggle";
import { NavLinks } from "@/components/kafe/NavLinks";
import { getComponents, listIssues } from "@/lib/kafe/queries";
import { nowMs } from "@/lib/kafe/format";
import { logout } from "../actions";

export default async function ConsoleLayout({ children }: LayoutProps<"/kafe">) {
  await connection();
  const [components, recent] = await Promise.all([
    getComponents(),
    listIssues({ from: new Date(nowMs() - 7 * 86_400_000), to: new Date(nowMs()), status: "open", sort: "impact" }),
  ]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/kafe" aria-label="Kafé, retour au comptoir">
            <Logo />
          </Link>
          <NavLinks />
          <div className="flex flex-1 justify-center">
            <SearchTrigger />
          </div>
          <LiveRefresh />
          <CupMeter />
          <ThemeToggle />
          {process.env.KAFE_ADMIN_PASSWORD ? (
            <form action={logout}>
              <button className="rounded-xl border border-line p-2 text-muted hover:text-cream" aria-label="Se déconnecter" title="Se déconnecter">
                <LogOut size={16} />
              </button>
            </form>
          ) : null}
        </div>
      </header>
      <CommandPalette components={components} issues={recent.map((i) => ({ id: i.id, title: i.title, component: i.component }))} />
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
