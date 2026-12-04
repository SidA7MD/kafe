"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";

const LINKS = [
  { href: "/kafe", label: "Comptoir" },
  { href: "/kafe/ops", label: "Salle des machines" },
];
const MUSEUM_URL = process.env.NEXT_PUBLIC_MUSEUM_URL;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="hidden items-center gap-0.5 lg:flex">
      {LINKS.map((l) => {
        const active = l.href === "/kafe" ? path === "/kafe" || path.startsWith("/kafe/issues") : path === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-2.5 py-1 text-[13px] transition-colors ${active ? "bg-surface-2 text-cream" : "text-muted hover:text-cream"}`}
          >
            {l.label}
          </Link>
        );
      })}
      {MUSEUM_URL && (
        <a
          href={MUSEUM_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px] text-muted transition-colors hover:text-cream"
        >
          Le musée <ExternalLink size={12} aria-hidden />
        </a>
      )}
    </nav>
  );
}
