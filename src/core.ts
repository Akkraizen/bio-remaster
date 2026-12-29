import { createApp, type App as VueApp } from "vue";
import "./style.css";
import "./common/style/style.scss";
import App from "./App.vue";
import router from "@/router";
import { i18n } from "@/i18n";
import { installUiSounds } from "@/utils/uiSounds.ts";
import { closeOverlays, installOverlayHotkeys, overlaysReady } from "@/hook/useOverlays.ts";
import { installEasterEggs } from "@/utils/easterEggs.ts";
import { installAchievementTracker } from "@/utils/achievementTracker.ts";
import { installVimKeys } from "@/utils/vimKeys.ts";
import { installPwaUpdates } from "@/hook/usePwaUpdate.ts";
import { installAnalytics } from "@/utils/analytics.ts";
import { installErrorReporter } from "@/utils/errorReporter.ts";
import { consumeRestoreLink } from "@/hook/useProgressTransfer.ts";
import { disableAmbient } from "@/utils/synthSounds.ts";

let app: VueApp | null = null;
let installed = false;

function installOnce() {
  if (installed) return;
  installed = true;
  installUiSounds();
  installOverlayHotkeys();
  installEasterEggs();
  installAchievementTracker();
  installVimKeys();
  installPwaUpdates();
  installAnalytics();
}

export async function mountCore() {
  if (app) return;
  const { pathname, search, hash } = window.location;
  app = createApp(App);
  installErrorReporter(app, router);
  installOnce();
  await router.replace(pathname + search + hash);
  app.use(i18n);
  app.use(router);
  consumeRestoreLink(router);
  app.mount("#app");
}

export function unmountCore() {
  if (!app) return;
  closeOverlays();
  app.unmount();
  app = null;
  overlaysReady.value = false;
  disableAmbient();
}
