import { describe, it, expect } from "vitest";
import { loadConfig } from "../src/config/load";

describe("config loader", () => {
  it("config.yaml 을 읽어 zod 검증 통과", () => {
    const config = loadConfig();
    expect(config.user.name).toBeTruthy();
    expect(config.user.birth_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(config.region.preferred.length).toBeGreaterThan(0);
    expect(config.region.max_distance_km).toBeGreaterThan(0);
    expect(config.notification.timezone).toBe("Asia/Seoul");
  });
});
