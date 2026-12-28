/**
 * Generates a logo variant per color theme.
 *
 * Template: public/logo.svg, a raw Illustrator export. Colors listed in COLOR_ROLES
 * are replaced with the theme's colors from src/common/style/_themes.scss.
 * Output:   public/logos/logo-<theme>.svg and simplified favicon-<theme>.svg
 *           (git-ignored, regenerated before dev/build)
 *           and white public/pwa-icon.svg (transparent) and public/pwa-icon-maskable.svg.
 *
 * Usage: npm run logos
 */
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  template: resolve(root, "public/logo.svg"),
  themes: resolve(root, "src/common/style/_themes.scss"),
  themeList: resolve(root, "src/config/boot.ts"),
  output: resolve(root, "public/logos"),
  pwaIcon: resolve(root, "public/pwa-icon.svg"),
  pwaIconMaskable: resolve(root, "public/pwa-icon-maskable.svg")
};

const COLOR_ROLES = {
  "#c6ff33": "accent",
  "#ffffff": "accent",
  "#d30832": "secondary"
};
const FIXED_COLORS = ["#000000"];
const FAVICON_HIDDEN_LAYERS = [
  "_Малые_лучи",
  "_Большие_лучи",
  "_Внутренняя_шестерня"
];
const FAVICON_VIEWBOX = "10 1 461 461";
const WHITE = { accent: "#ffffff", secondary: "#ffffff" };

const fail = (message) => {
  console.error(`[logos] ${message}`);
  process.exit(1);
};

/** Theme name -> { bg, accent, secondary }, parsed from the $themes map */
function readThemes() {
  const scss = readFileSync(paths.themes, "utf8");
  const themes = new Map();
  // Matches each "  name: (" block of the $themes map
  const blockPattern = /^ {2}([\w-]+): \(\s*$([\s\S]*?)^ {2}\)/gm;

  for (const [, name, body] of scss.matchAll(blockPattern)) {
    const colors = {};
    for (const key of ["bg", "accent", "secondary"]) {
      const color = body.match(
        new RegExp(`^\\s*${key}:\\s*(#[0-9a-fA-F]{3,8})\\s*,?\\s*$`, "m")
      );
      if (!color) fail(`theme "${name}" has no hex "${key}" in _themes.scss`);
      colors[key] = color[1];
    }
    themes.set(name, colors);
  }

  if (themes.size === 0) fail("no themes found in _themes.scss");

  const defaultName = scss.match(/^\$default-theme:\s*([\w-]+)/m)?.[1];
  if (!themes.has(defaultName))
    fail("$default-theme is missing or unknown in _themes.scss");
  return { themes, defaultTheme: themes.get(defaultName) };
}

/** Theme names in src/config/boot.ts, used by the app and the inline boot script */
function readAppThemes() {
  const source = readFileSync(paths.themeList, "utf8");
  const list = source.match(/export const themes = \[([\s\S]*?)\]/);
  if (!list)
    fail("could not find `export const themes = [...]` in src/config/boot.ts");
  return [...list[1].matchAll(/"([\w-]+)"/g)].map(([, name]) => name);
}

const COLOR =
  /((?:fill|stroke|stop-color)\s*[=:]\s*["']?)(#[0-9a-f]{3,8}|white|black)\b/gi;

function normalizeColor(color) {
  const value = color.toLowerCase();
  if (value === "white") return "#ffffff";
  if (value === "black") return "#000000";
  return value.length === 4 ? value.replace(/[0-9a-f]/g, "$&$&") : value;
}

function readTemplate() {
  const source = readFileSync(paths.template, "utf8")
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata\b[\s\S]*?<\/metadata>/g, "")
    .trim();
  const clean = (value) =>
    value.replace(/\s(?:id|data-name|xmlns:i)="[^"]*"/g, "");
  const svg = clean(source);

  const colors = new Set(
    [...svg.matchAll(COLOR)].map(([, , color]) => normalizeColor(color))
  );
  const unknown = [...colors].filter(
    (c) => !COLOR_ROLES[c] && !FIXED_COLORS.includes(c)
  );
  if (unknown.length)
    fail(
      `public/logo.svg has colors without a role: ${unknown.join(", ")}; add them to COLOR_ROLES`
    );
  if (![...colors].some((c) => COLOR_ROLES[c] === "accent"))
    fail("public/logo.svg has no accent color to recolor");

  const viewBox = svg.match(/<svg\b[^>]*\sviewBox="([^"]+)"/)?.[1];
  if (!viewBox) fail("public/logo.svg has no viewBox");
  const inner = (value) =>
    value.slice(
      value.indexOf(">", value.indexOf("<svg")) + 1,
      value.lastIndexOf("</svg>")
    );

  const simplified = FAVICON_HIDDEN_LAYERS.reduce((result, id) => {
    const layer = new RegExp(`<path\\b[^>]*\\sid="${id}"[^>]*/>`);
    if (!layer.test(result))
      fail(`public/logo.svg has no "${id}" layer to hide in the favicon`);
    return result.replace(layer, "");
  }, source);
  const favicon = {
    viewBox: FAVICON_VIEWBOX,
    content: inner(clean(simplified))
  };

  return { viewBox, content: inner(svg), favicon };
}

const recolor = (svg, theme) =>
  svg.replace(COLOR, (match, prefix, color) => {
    const role = COLOR_ROLES[normalizeColor(color)];
    return role ? `${prefix}${theme[role]}` : match;
  });

const renderLogo = ({ viewBox, content }, theme) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="${viewBox}">${recolor(content, theme)}</svg>\n`;

const renderPwaIcon = ({ viewBox, content }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <mask id="logo" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
    <svg x="16" y="16" width="480" height="480" viewBox="${viewBox}">${recolor(content, WHITE)}</svg>
  </mask>
  <rect width="512" height="512" fill="#ffffff" mask="url(#logo)" />
</svg>
`;

const renderMaskableIcon = ({ viewBox, content }, background) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${background}" />
  <svg x="77" y="77" width="358" height="358" viewBox="${viewBox}">${recolor(content, WHITE)}</svg>
</svg>
`;

function main() {
  const template = readTemplate();
  const { themes, defaultTheme } = readThemes();
  const appThemes = readAppThemes();

  // Catch a theme added in only one of the two places
  const missingInScss = appThemes.filter((name) => !themes.has(name));
  const missingInApp = [...themes.keys()].filter(
    (name) => !appThemes.includes(name)
  );
  if (missingInScss.length || missingInApp.length) {
    fail(
      "theme lists are out of sync:" +
        (missingInScss.length
          ? `\n  in src/config/boot.ts only: ${missingInScss.join(", ")}`
          : "") +
        (missingInApp.length
          ? `\n  in _themes.scss only: ${missingInApp.join(", ")}`
          : "")
    );
  }

  // Start clean so logos of removed themes don't linger
  rmSync(paths.output, { recursive: true, force: true });
  mkdirSync(paths.output, { recursive: true });

  for (const [name, theme] of themes) {
    writeFileSync(
      resolve(paths.output, `logo-${name}.svg`),
      renderLogo(template, theme)
    );
    writeFileSync(
      resolve(paths.output, `favicon-${name}.svg`),
      renderLogo(template.favicon, theme)
    );
  }
  writeFileSync(paths.pwaIcon, renderPwaIcon(template));
  writeFileSync(
    paths.pwaIconMaskable,
    renderMaskableIcon(template, defaultTheme.bg)
  );

  const files = readdirSync(paths.output);
  console.log(
    `[logos] ${files.length} files -> public/logos (${[...themes.keys()].join(", ")})`
  );
}

main();
