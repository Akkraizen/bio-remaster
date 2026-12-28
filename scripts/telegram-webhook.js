import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.MODERATION_SECRET ?? token;
const origin = (process.argv[2] ?? "https://akkraizen.dev").replace(/\/$/, "");

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set");
  process.exit(1);
}

const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    url: `${origin}/api/telegram`,
    secret_token: createHmac("sha256", secret).update("telegram-webhook").digest("hex").slice(0, 32),
    allowed_updates: ["message", "callback_query"]
  })
});
const result = await response.json();
console.log(result.ok ? `Webhook set to ${origin}/api/telegram. Now send /start to the bot.` : `Failed: ${result.description}`);
if (!result.ok) process.exitCode = 1;
