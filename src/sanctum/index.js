import { $, calm, host, isDark, labels, root, state, store, temple, veil } from "./dom.js";
import { HALLS } from "./halls.js";
import { transitions } from "./transitions.js";
import "./board.js";
import "./strings.js";

let stage = null;

export function createSanctum({ from, open, mountCore, unmountCore }) {
  state.current = from;
  temple.hidden = from !== "sanctum";

  const nameTheme = () => ($("theme").textContent = isDark() ? "Светлая тема" : "Тёмная тема");
  $("theme").onclick = () => {
    host.dataset.theme = isDark() ? "light" : "dark";
    store.set("theme", host.dataset.theme);
    nameTheme();
  };
  nameTheme();

  $("hint").textContent = matchMedia("(pointer: coarse)").matches
    ? "Потяни вверх, чтобы пройти вглубь"
    : "Крути колёсико, чтобы пройти вглубь";

  root.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(link.getAttribute("href"));
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (state.current === "core") return;
      event.stopImmediatePropagation();
      if (event.key === "Escape" && state.current !== "sanctum") return open("/");
      if (state.current !== "sanctum" || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const now = labels.indexOf(root.activeElement);
      const next = event.key === "ArrowRight" ? now + 1 : Math.max(now, 1) - 1;
      labels[Math.min(labels.length - 1, next)].focus();
    },
    true
  );

  async function show(id) {
    const previous = state.current;
    if (id === "core") await mountCore();
    if (previous === "core") unmountCore();
    state.current = id;
    temple.hidden = id !== "sanctum";
    for (const hall of HALLS) if ($(hall.id)) $(hall.id).hidden = hall.id !== id;

    if (id === "sanctum") {
      stage?.back(previous);
      labels.find((label) => label.dataset.id === previous)?.focus({ preventScroll: true });
      return;
    }
    stage?.rest();
    if (!state.seen.includes(id)) {
      state.seen = [...state.seen, id];
      store.set("seen", state.seen);
    }
    $(id)?.querySelector(".back").focus({ preventScroll: true });
  }

  async function enter(id) {
    veil.classList.add("busy");
    try {
      if (stage && !calm.matches && (state.current === "sanctum" || id === "sanctum")) {
        await stage.pass(state.current, id);
        return;
      }
      const reveal = await transitions[calm.matches ? "sanctum" : id]({ x: innerWidth / 2, y: innerHeight / 2 });
      await show(id);
      await reveal();
    } finally {
      veil.replaceChildren();
      veil.classList.remove("busy");
    }
  }

  async function raise() {
    try {
      const { buildStage } = await import("./scene/stage.js");
      const built = await buildStage(show, (id) => open(labels.find((label) => label.dataset.id === id).getAttribute("href")));
      if (veil.classList.contains("busy")) await new Promise((resolve) => new MutationObserver((_, watcher) => { if (!veil.classList.contains("busy")) { watcher.disconnect(); resolve() } }).observe(veil, { attributes: true }));
      stage = built;
      temple.classList.add("ready");
      if (state.current !== "sanctum") return;
      stage.wake();
      if (!store.get("intro", false)) stage.intro();
      store.set("intro", true);
    } catch (error) {
      console.error(error);
      $("state").textContent = "3D не запустилось в этом браузере. Залы открываются по ссылкам.";
      $("again").hidden = true;
    }
  }
  void raise();

  for (const hall of HALLS) if ($(hall.id)) $(hall.id).hidden = hall.id !== from;

  return { enter };
}
