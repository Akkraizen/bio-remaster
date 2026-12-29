import { metaTags, type PageMeta } from "@/config/seo.ts";

export function applyMeta(meta: PageMeta) {
  document.title = meta.title;
  for (const [selector, attribute, value] of metaTags(meta))
    document.querySelector(selector)?.setAttribute(attribute, value);
}
