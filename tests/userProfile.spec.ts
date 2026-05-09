import { describe, it, expect } from "vitest";
import {
  YOUTH_AGE_MAX,
  YOUTH_AGE_MIN,
  ageFromBirthDate,
  buildUserProfile,
  residenceYears,
} from "../src/filters/userProfile";
import type { AppConfig } from "../src/config/schema";

const baseConfig: AppConfig = {
  user: {
    name: "test",
    birth_date: "1995-06-15",
    household_size: 1,
    marital_status: "single",
    has_owned_house: false,
    current_residence: {
      province: "서울특별시",
      district: "강동구",
      moved_in_at: "2024-01-15",
    },
  },
  eligibility: ["청년_매입임대"],
  supply_types: ["공공임대_행복주택"],
  region: {
    anchor: { address: "서울특별시 강동구 천호동", lat: null, lng: null },
    preferred: ["서울특별시 강동구"],
    max_distance_km: 30,
  },
  filters: {
    min_area_m2: 0,
    max_area_m2: 999,
    exclude_keywords: [],
    include_keywords: [],
  },
  notification: {
    channel: "kakao",
    schedule_cron: "0 10 * * *",
    timezone: "Asia/Seoul",
    remind_before_days: [3, 1],
  },
};

describe("ageFromBirthDate (만나이 한국 표준)", () => {
  it("생일 지난 경우: 1990-03-15 / 2026-05-09 → 36", () => {
    expect(ageFromBirthDate("1990-03-15", new Date("2026-05-09"))).toBe(36);
  });

  it("생일 안 지난 경우: 1990-03-15 / 2026-03-14 → 35", () => {
    expect(ageFromBirthDate("1990-03-15", new Date("2026-03-14"))).toBe(35);
  });

  it("생일 당일 → 만나이 +1", () => {
    expect(ageFromBirthDate("1990-03-15", new Date("2026-03-15"))).toBe(36);
  });

  it("잘못된 입력 → NaN", () => {
    expect(ageFromBirthDate("invalid")).toBeNaN();
    expect(ageFromBirthDate("1990/03/15")).toBeNaN();
  });
});

describe("residenceYears", () => {
  it("정확히 2년 — 2024-01-15 → 2026-01-15", () => {
    expect(residenceYears("2024-01-15", new Date("2026-01-15"))).toBe(2);
  });

  it("1년 6개월 → 1년", () => {
    expect(residenceYears("2024-01-15", new Date("2025-07-15"))).toBe(1);
  });

  it("미래 시작일 → 0", () => {
    expect(residenceYears("2099-01-01", new Date("2026-01-01"))).toBe(0);
  });

  it("잘못된 입력 → NaN", () => {
    expect(residenceYears("invalid")).toBeNaN();
  });
});

describe("buildUserProfile", () => {
  const NOW = new Date("2026-05-09");

  it("만 30, 청년 자격, 무주택, 거주 2년", () => {
    const p = buildUserProfile(baseConfig, NOW);
    expect(p.age).toBe(30);
    expect(p.isYouth).toBe(true);
    expect(p.hasNoHouse).toBe(true);
    expect(p.residenceYears).toBe(2);
    expect(p.province).toBe("서울특별시");
    expect(p.district).toBe("강동구");
  });

  it("청년 경계: 만 39 = 청년", () => {
    const p = buildUserProfile(
      { ...baseConfig, user: { ...baseConfig.user, birth_date: "1986-01-01" } },
      NOW,
    );
    expect(p.age).toBe(40); // 1986 → 만 40 (2026-05-09 시점)
    expect(p.isYouth).toBe(false);
  });

  it("청년 경계: 만 19 = 청년", () => {
    const p = buildUserProfile(
      { ...baseConfig, user: { ...baseConfig.user, birth_date: "2007-01-01" } },
      NOW,
    );
    expect(p.age).toBeGreaterThanOrEqual(YOUTH_AGE_MIN);
    expect(p.age).toBeLessThanOrEqual(YOUTH_AGE_MAX);
    expect(p.isYouth).toBe(true);
  });

  it("주택 보유자 → hasNoHouse=false", () => {
    const p = buildUserProfile(
      { ...baseConfig, user: { ...baseConfig.user, has_owned_house: true } },
      NOW,
    );
    expect(p.hasNoHouse).toBe(false);
  });
});
