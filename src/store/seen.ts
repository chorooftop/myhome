import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const SEEN_PATH = "data/seen.json";

export function loadSeen(): Set<string> {
  if (!existsSync(SEEN_PATH)) return new Set();
  try {
    const raw = readFileSync(SEEN_PATH, "utf8");
    const ids = JSON.parse(raw) as string[];
    return new Set(ids);
  } catch {
    return new Set();
  }
}

export function saveSeen(seen: Set<string>): void {
  const dir = dirname(SEEN_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(SEEN_PATH, JSON.stringify([...seen], null, 2), "utf8");
}
