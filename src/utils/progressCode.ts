import { achievementIds, type AchievementId } from "@/config/achievementIds.ts";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 12;
const VERSION = 1n;
const MASK_BITS = 32n;
const BEST_BITS = 10n;
const CHECK_BITS = 14n;
const MAX_BEST = (1 << Number(BEST_BITS)) - 1;

export interface Progress {
  achievements: AchievementId[];
  snakeBest: number;
}

const low = (value: bigint, bits: bigint) => value & ((1n << bits) - 1n);

function checksum(payload: bigint): bigint {
  let hash = 0x811c9dc5;
  for (const char of payload.toString(16)) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return low(BigInt(hash ^ (hash >>> 14)) & 0xffffffffn, CHECK_BITS);
}

export function encodeProgress({ achievements, snakeBest }: Progress): string {
  let mask = 0n;
  for (const id of achievements) mask |= 1n << BigInt(achievementIds.indexOf(id));
  const best = BigInt(Math.min(Math.max(Math.trunc(snakeBest) || 0, 0), MAX_BEST));
  const payload = (((VERSION << MASK_BITS) | mask) << BEST_BITS) | best;
  let value = (payload << CHECK_BITS) | checksum(payload);
  let code = "";
  for (let index = 0; index < LENGTH; index++) {
    code = ALPHABET[Number(value & 31n)] + code;
    value >>= 5n;
  }
  return code.match(/.{4}/g)!.join("-");
}

export function decodeProgress(input: string): Progress | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (code.length !== LENGTH) return null;
  let value = 0n;
  for (const char of code) {
    const digit = ALPHABET.indexOf(char);
    if (digit < 0) return null;
    value = (value << 5n) | BigInt(digit);
  }
  const payload = value >> CHECK_BITS;
  if (low(value, CHECK_BITS) !== checksum(payload) || payload >> (MASK_BITS + BEST_BITS) !== VERSION) return null;
  const mask = low(payload >> BEST_BITS, MASK_BITS);
  return {
    achievements: achievementIds.filter((_, index) => (mask >> BigInt(index)) & 1n),
    snakeBest: Number(low(payload, BEST_BITS))
  };
}
