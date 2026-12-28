import type { App } from "vue";
import type { Router } from "vue-router";

const MAX_REPORTS = 3;
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
  /^(TypeError: )?(Failed to fetch|Load failed|NetworkError)/i,
  /AbortError/
];
const FOREIGN = /(?:chrome|moz|safari-web)-extension:\/\//;

const seen = new Set<string>();

export function reportError(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const stack = (error instanceof Error && error.stack) || "";
  if (!navigator.onLine || seen.size >= MAX_REPORTS || seen.has(message)) return;
  if (FOREIGN.test(stack) || IGNORED.some((pattern) => pattern.test(message))) return;
  seen.add(message);
  fetch("/api/error", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: message.slice(0, 300),
      stack: stack.slice(0, 1500),
      path: window.location.pathname,
      version: __APP_VERSION__
    }),
    keepalive: true
  }).catch(() => {});
}

export function installErrorReporter(app: App, router: Router) {
  if (!import.meta.env.PROD) return;
  window.addEventListener("error", (event) => {
    if (event.error || event.message) reportError(event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
  router.onError(reportError);
  app.config.errorHandler = (error) => {
    console.error(error);
    reportError(error);
  };
}
