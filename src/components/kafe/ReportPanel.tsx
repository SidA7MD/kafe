"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Download, GitPullRequestArrow, Link2, ReceiptText } from "lucide-react";

/** "Bon de commande": the report the admin hands to the developers. */
export function ReportPanel({ id, title }: { id: string; title: string }) {
  const [md, setMd] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const repo = process.env.NEXT_PUBLIC_KAFE_GITHUB_REPO;

  async function load() {
    if (md) return md;
    setLoading(true);
    const res = await fetch(`/api/kafe/issues/${id}/report`);
    const text = await res.text();
    setMd(text);
    setLoading(false);
    return text;
  }

  async function copy() {
    const text = await load();
    await navigator.clipboard.writeText(text);
    toast.success("Bon de commande copié", { description: "Collez-le dans Slack, Discord ou un ticket." });
  }

  async function download() {
    const text = await load();
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `kafe-${id.slice(0, 8)}.md` });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function github() {
    const text = await load();
    const body = text.length > 6000 ? `${text.slice(0, 6000)}\n\n…(tronqué, voir le lien Kafé)` : text;
    window.open(
      `https://github.com/${repo}/issues/new?title=${encodeURIComponent(`[Kafé] ${title}`.slice(0, 200))}&body=${encodeURIComponent(body)}&labels=bug`,
      "_blank",
      "noopener",
    );
  }

  return (
    <div className="card p-5">
      <div className="flex items-center gap-2">
        <ReceiptText size={17} className="text-caramel" />
        <h3 className="font-display text-lg text-cream">Bon de commande</h3>
      </div>
      <p className="mt-1 text-sm text-muted">Tout ce qu&apos;il faut pour transmettre aux développeurs : quoi, où, quand, impact, pistes, pile d&apos;appels.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-primary col-span-2" onClick={copy} disabled={loading}>
          <Copy size={15} /> Copier le rapport
        </button>
        <button className="btn btn-ghost" onClick={download}>
          <Download size={15} /> .md
        </button>
        <button
          className="btn btn-ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(location.href.split("?")[0]);
            toast.success("Lien copié");
          }}
        >
          <Link2 size={15} /> Lien
        </button>
        {repo && (
          <button className="btn btn-ghost col-span-2" onClick={github}>
            <GitPullRequestArrow size={15} /> Créer l&apos;issue GitHub
          </button>
        )}
      </div>
      <button className="mt-3 text-xs text-muted underline-offset-4 hover:text-cream hover:underline" onClick={load}>
        {md ? "" : "Aperçu du ticket"}
      </button>
      {md && (
        <pre className="mt-1 max-h-96 overflow-auto rounded-xl border border-dashed border-line bg-bg/60 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-cream">
          {md}
        </pre>
      )}
    </div>
  );
}
