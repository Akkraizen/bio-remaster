import { verify } from "./_lib/http.js";
import { discard, findEntry, publish } from "./_lib/guestbook.js";
import { BOARD_KEY, NAME_PATTERN } from "./_lib/snake.js";
import { getStore } from "./_lib/store.js";
import { escapeHtml } from "./_lib/telegram.js";

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050505;color:#e6e6e6;font:15px/1.6 ui-monospace,monospace}main{max-width:520px;padding:24px;border:1px solid #c6ff33}h1{margin:0 0 12px;color:#c6ff33;font-size:18px}a{color:#c6ff33}blockquote{margin:12px 0;padding-left:12px;border-left:2px solid #c6ff3366;white-space:pre-wrap;overflow-wrap:anywhere}form{display:flex;gap:12px;margin-top:20px}button{flex:1;padding:12px;border:1px solid #c6ff33;background:none;color:#c6ff33;font:inherit;cursor:pointer}button:hover{background:#c6ff33;color:#050505}</style></head>
<body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"
      }
    }
  );
}

async function handle(params: URLSearchParams, action: string | null): Promise<Response> {
  const id = params.get("id") ?? "";
  const kind = params.get("kind") ?? "";
  const signature = params.get("sig");
  if (!["guestbook", "snake"].includes(kind) || !verify(`moderate:${kind}:${id}`, signature))
    return page("ACCESS DENIED", "<p>Signature check failed.</p>", 403);
  const store = getStore();
  if (!store) return page("OFFLINE", "<p>Storage is not configured.</p>", 503);

  const form = (buttons: [string, string][]) =>
    `<form method="post" action="/api/moderate">${Object.entries({ id, kind, sig: signature! })
      .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`)
      .join("")}${buttons.map(([value, label]) => `<button name="action" value="${value}">${label}</button>`).join("")}</form>`;

  if (kind === "snake") {
    if (!NAME_PATTERN.test(id)) return page("NOT FOUND", "<p>No such player.</p>", 404);
    if (action !== "remove") return page("LEADERBOARD", `<p>Remove <b>${escapeHtml(id)}</b>?</p>${form([["remove", "Remove"]])}`);
    await store.dropScore(BOARD_KEY, id);
    return page("REMOVED", `<p><b>${escapeHtml(id)}</b> is off the leaderboard.</p>`);
  }

  const found = await findEntry(store, id);
  if (!found) return page("NOT FOUND", "<p>There is no such entry. It may be handled already.</p>", 404);
  const quote = `<p><b>${escapeHtml(found.entry.name)}</b></p><blockquote>${escapeHtml(found.entry.message)}</blockquote>`;

  if (action === "approve") {
    await publish(store, found);
    return page(
      "APPROVED",
      `${quote}<p>The entry is public now (cached for up to 30 seconds). <a href="/core/uplink">Open the log</a></p>${form([["remove", "Remove"]])}`
    );
  }
  if (action === "remove") {
    await discard(store, found);
    return page("REMOVED", `${quote}<p>The entry was removed.</p>`);
  }
  return found.state === "pending"
    ? page("AWAITING MODERATION", quote + form([["approve", "Approve"], ["remove", "Reject"]]))
    : page("PUBLISHED", quote + form([["remove", "Remove"]]));
}

export const GET = (request: Request): Promise<Response> => handle(new URL(request.url).searchParams, null);

export async function POST(request: Request): Promise<Response> {
  const params = new URLSearchParams((await request.text()).slice(0, 2000));
  return handle(params, params.get("action"));
}
