# Akkraizen bio

My own website for bio, written on TypeScript + Vue.js.

This site shows my experience, projects, hobbies, preferences, tells about who I am.

For install:

```bash
pnpm install
```

For dev run:

```bash
pnpm run dev
```

For create prod distribution:

```bash
pnpm run build
```

Prod distribution created in `/dist` directory.

For preview prod distribution:

```bash
pnpm run preview
```

## Services

Set these variables in Vercel (or in `.env.local` for development). Without Redis the dev server keeps data in memory, without Telegram it prints messages to the console.

| Variable | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | contact form, guestbook moderation, error reports |
| `TELEGRAM_OWNER_ID` | your Telegram user id, only needed if `TELEGRAM_CHAT_ID` is not a private chat |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis: guestbook, snake leaderboard, achievement rarity |
| `MODERATION_SECRET` | signs moderation links, snake sessions and the webhook |
| `GITHUB_TOKEN` | project telemetry at build time |
| `VITE_UMAMI_WEBSITE_ID`, `VITE_UMAMI_SRC`, `VITE_UMAMI_DOMAINS` | analytics |

To moderate and answer guestbook entries inside Telegram, deploy, put the same `TELEGRAM_BOT_TOKEN` and `MODERATION_SECRET` into `.env.local`, connect the webhook and send `/start` to the bot:

```bash
pnpm run telegram:webhook https://akkraizen.dev
```
