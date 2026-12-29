import type { Hall } from "./paths.ts";

export function createSanctum(options: {
  from: Hall;
  open: (path: string) => void;
  mountCore: () => Promise<void>;
  unmountCore: () => void;
}): { enter: (id: Hall) => Promise<void> };
