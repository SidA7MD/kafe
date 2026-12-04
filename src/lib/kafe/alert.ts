import type { Issue } from "@/db/schema";
import { log } from "./log";

const COLORS = { fatal: 0xff4d5e, error: 0xe0674f, warn: 0xe8b04b, info: 0x8fb8a8, debug: 0xa8968a };

/** Sends a Discord message. Never throws: alerting must not break ingestion. */
export async function sendAlert(issue: Issue, reason: string, baseUrl?: string) {
  const hook = process.env.DISCORD_WEBHOOK_URL;
  log.warn("kafe.alert", { reason, issue: issue.id, title: issue.title });
  if (!hook) return;
  const link = baseUrl ? `${baseUrl}/kafe/issues/${issue.id}` : undefined;
  try {
    await fetch(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "Kafé",
        embeds: [
          {
            title: `☕ ${reason}`,
            description: `**${issue.title}**\nComposant : \`${issue.component}\` · ${issue.eventCount} occurrence(s)`,
            url: link,
            color: COLORS[issue.level],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (e) {
    log.error("kafe.alert.failed", { error: String(e) });
  }
}
