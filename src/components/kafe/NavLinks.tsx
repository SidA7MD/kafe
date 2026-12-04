"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/kafe", label: "Comptoir" },
  { href: "/kafe/ops", label: "Salle des machines" },
  { href: "/", label: "L'appli" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-1 lg:flex">
      {LINKS.map((l) => {
        const active = l.href === "/kafe" ? path === "/kafe" || path.startsWith("/kafe/issues") : path === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${active ? "bg-surface-2 text-cream" : "text-muted hover:text-cream"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
