import { hallPages } from "@/config/seo.ts";
import { applyMeta } from "@/utils/applyMeta.ts";
import { hallAt, type Hall } from "./paths.ts";

let current: Hall | null = null;
let busy = false;
let sanctum: { enter: (id: Hall) => Promise<void> } | null = null;

const loadCore = () => import("@/core.ts");
const target = () => hallAt(window.location.pathname);

async function loadSanctum(from: Hall) {
  const { createSanctum } = await import("./index.js");
  return createSanctum({
    from,
    open,
    mountCore: async () => (await loadCore()).mountCore(),
    unmountCore: () => void loadCore().then((core) => core.unmountCore())
  });
}

async function move(id: Hall) {
  if (id !== "core") applyMeta(hallPages[id]);
  if (current === null && id === "core") return (await loadCore()).mountCore();
  if (current === null) {
    document.getElementById("app")?.replaceChildren();
    sanctum = await loadSanctum(id);
    return;
  }
  if (id === "core") void loadCore().catch(() => {});
  sanctum ??= await loadSanctum(current);
  await sanctum.enter(id);
}

async function sync() {
  if (busy) return;
  busy = true;
  try {
    while (target() !== current) {
      const id = target();
      await move(id);
      current = id;
    }
  } catch (error) {
    if (current === null) throw error;
    console.error(error);
    window.location.reload();
  } finally {
    busy = false;
  }
}

export function open(path: string) {
  if (path === window.location.pathname) return;
  window.history.pushState(null, "", path);
  void sync();
}

export function startShell() {
  window.addEventListener(
    "popstate",
    (event) => {
      if (current === "core" && target() === "core") return;
      event.stopImmediatePropagation();
      void sync();
    },
    true
  );
  return sync();
}
