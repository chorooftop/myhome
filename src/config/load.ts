import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { configSchema, type AppConfig } from "./schema";

export function loadConfig(path = "config.yaml"): AppConfig {
  const abs = resolve(process.cwd(), path);
  const raw = readFileSync(abs, "utf8");
  const obj = parseYaml(raw);
  return configSchema.parse(obj);
}
