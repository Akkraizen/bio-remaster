export const BOARD_KEY = "snake:board";
export const BOARD_SIZE = 10;
export const BOARD_KEEP = 100;
export const SESSION_TTL = 2 * 60 * 60;
export const NAME_PATTERN = /^[A-Z0-9_-]{2,12}$/;
export const usedKey = (signature: string) => `snake:used:${signature}`;
