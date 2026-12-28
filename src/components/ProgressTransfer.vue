<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { renderSVG } from "uqr";
import { useI18n } from "@/i18n";
import { achievementCount } from "@/utils/achievements.ts";
import { exportProgress, importProgress, pendingRestore, restoreLink } from "@/hook/useProgressTransfer.ts";
import { playAlarm, playConfirm } from "@/utils/synthSounds.ts";

const { t } = useI18n();

const root = ref<HTMLElement | null>(null);
const shown = ref(false);
const copied = ref(false);
const input = ref("");
const result = ref<{ ok: boolean; text: string } | null>(null);

const code = computed(() => (achievementCount.value >= 0 ? exportProgress() : ""));
const qr = computed(() =>
  shown.value ? renderSVG(restoreLink(code.value), { border: 2, whiteColor: "#ffffff", blackColor: "#050505" }) : ""
);

function toggle() {
  shown.value = !shown.value;
  playConfirm();
}

async function copy() {
  try {
    await navigator.clipboard.writeText(code.value);
    copied.value = true;
    playConfirm();
    setTimeout(() => (copied.value = false), 1500);
  } catch {}
}

function restore() {
  const added = importProgress(input.value);
  if (added === null) {
    result.value = { ok: false, text: t("transfer.invalid") };
    playAlarm(true);
    return;
  }
  result.value = { ok: true, text: added ? t("transfer.restored", { count: added }) : t("transfer.nothingNew") };
  input.value = "";
  playConfirm();
}

onMounted(() => {
  if (!pendingRestore.value) return;
  input.value = pendingRestore.value;
  pendingRestore.value = "";
  setTimeout(() => root.value?.scrollIntoView({ block: "center" }), 350);
});
</script>

<template>
  <div ref="root" class="transfer">
    <p class="transfer-intro">{{ t("transfer.intro") }}</p>
    <button type="button" class="transfer-link" :aria-expanded="shown" @click="toggle">
      {{ t(shown ? "transfer.hide" : "transfer.show") }}
    </button>
    <div v-if="shown" class="transfer-export">
      <div class="transfer-qr" role="img" :aria-label="t('transfer.qr')" v-html="qr" />
      <div class="transfer-side">
        <code class="transfer-code">{{ code }}</code>
        <button type="button" class="transfer-link" @click="copy">
          {{ t(copied ? "transfer.copied" : "transfer.copy") }}
        </button>
      </div>
    </div>
    <form class="transfer-form" @submit.prevent="restore">
      <input
        v-model="input"
        class="transfer-input"
        type="text"
        placeholder="XXXX-XXXX-XXXX"
        :aria-label="t('transfer.input')"
        maxlength="20"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
      />
      <button type="submit" class="transfer-link" :disabled="!input.trim()">{{ t("transfer.apply") }}</button>
    </form>
    <p v-if="result" class="transfer-result" :class="{ failed: !result.ok }" role="status">{{ result.text }}</p>
  </div>
</template>

<style scoped lang="scss">
@use "@style/_vars";
@use "@style/_mixins";

.transfer {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
  font-size: 0.7rem;
  letter-spacing: 1px;
}

.transfer-intro,
.transfer-result {
  margin: 0;
  line-height: 1.5;
}

.transfer-intro {
  opacity: 0.7;
}

.transfer-result {
  color: vars.$accent-color;

  &.failed {
    color: vars.$warning-color;
  }
}

.transfer-link {
  padding: 0;
  border: none;
  font: inherit;
  text-transform: uppercase;
  cursor: pointer;
  @include mixins.cyber-link;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
}

.transfer-export {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
}

.transfer-qr {
  width: 148px;
  height: 148px;
  background: #ffffff;

  :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
}

.transfer-side {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
}

.transfer-code {
  color: vars.$accent-color;
  font-family: inherit;
  font-size: 1rem;
  font-weight: bold;
  letter-spacing: 2px;
  user-select: all;
}

.transfer-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
}

.transfer-input {
  width: 13.5rem;
  max-width: 100%;
  box-sizing: border-box;
  padding: 0.45rem 0.6rem;
  border: 1px solid vars.alpha(vars.$accent-color, 0.35);
  border-left-width: 3px;
  background: vars.alpha(vars.$accent-color, 0.04);
  color: vars.$text-color;
  font: inherit;
  font-size: 0.85rem;
  text-transform: uppercase;

  &::placeholder {
    color: vars.$text-color;
    opacity: 0.35;
  }

  &:focus {
    outline: none;
    border-color: vars.$accent-color;
  }
}
</style>
