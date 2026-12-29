import markup from "./sanctum.html?raw";
import styles from "./sanctum.css?inline";

const FONTS = "https://fonts.googleapis.com/css2?family=Archivo+Black&family=Unbounded:wght@700&family=Onest:wght@400;500;600&family=Alegreya+Sans:wght@400;500;700&family=Forum&family=Oswald:wght@700&display=swap";

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("sanctum-" + key)) ?? fallback } catch { return fallback } },
  set(key, value) { try { localStorage.setItem("sanctum-" + key, JSON.stringify(value)) } catch {} }
};

const fonts = document.createElement("link");
fonts.rel = "stylesheet";
fonts.href = FONTS;
document.head.append(fonts);

export const host = document.createElement("div");
host.id = "sanctum";
host.dataset.theme = store.get("theme", "dark") === "light" ? "light" : "dark";
export const root = host.attachShadow({ mode: "open" });
root.innerHTML = `<style>${styles}</style>${markup}`;
document.body.append(host);

export const $ = (id) => root.getElementById(id);
export const temple = $("temple"), veil = $("veil"), view = $("view");
export const labels = [...root.querySelectorAll(".hall")];
export const isDark = () => host.dataset.theme === "dark";
export const calm = { get matches() { return document.documentElement.dataset.motion === "reduced" } };
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const state = { current: null, seen: store.get("seen", []) };
