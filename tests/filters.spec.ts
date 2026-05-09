import { describe, it, expect } from "vitest";
import { haversineKm, regionPriority } from "../src/filters/region";
import { matchesArea } from "../src/filters/area";
import type { Announcement } from "../src/types/announcement";
import type { AppConfig } from "../src/config/schema";

describe("haversineKm", () => {
  it("같은 점이면 0", () => {
    expect(
      haversineKm({ lat: 37.5, lng: 127.0 }, { lat: 37.5, lng: 127.0 }),
    ).toBe(0);
  });

  it("강동구 천호동 ↔ 송파구 잠실 = 2~8km 범위", () => {
    const a = { lat: 37.5384, lng: 127.1238 };
    const b = { lat: 37.5133, lng: 127.1028 };
    const d = haversineKm(a, b);
    expect(d).toBeGreaterThan(2);
    expect(d).toBeLessThan(8);
  });
});

describe("regionPriority", () => {
  const cfg = {
    region: {
      preferred: [
        "서울특별시 강동구",
        "경기도 구리시",
        "서울특별시",
      ],
    },
  } as unknown as AppConfig;

  const make = (province: string, district: string): Announcement =>
    ({
      region: { province, district, fullAddress: `${province} ${district}` },
    }) as Announcement;

  it("정확히 일치하는 시·구는 인덱스 0", () => {
    expect(regionPriority(make("서울특별시", "강동구"), cfg)).toBe(0);
  });

  it("두번째 항목 매칭", () => {
    expect(regionPriority(make("경기도", "구리시"), cfg)).toBe(1);
  });

  it("폴백 (광역시·도 단위) 적용", () => {
    expect(regionPriority(make("서울특별시", "은평구"), cfg)).toBe(2);
  });

  it("매칭 없으면 Infinity", () => {
    expect(regionPriority(make("부산광역시", "해운대구"), cfg)).toBe(
      Number.POSITIVE_INFINITY,
    );
  });

  describe("LH 처럼 district 가 비어있는 경우 — title 키워드 폴백", () => {
    const makeWithTitle = (
      province: string,
      title: string,
    ): Announcement =>
      ({
        title,
        region: { province, district: "", fullAddress: province },
      }) as Announcement;

    it("title 에 '구리' 포함 → '경기도 구리시' 매칭 (인덱스 1)", () => {
      expect(
        regionPriority(
          makeWithTitle("경기도", "구리,남양주시 행복주택 예비입주자모집"),
          cfg,
        ),
      ).toBe(1);
    });

    it("preferred 에 '경기도' 폴백 있고 시·구 root 매칭 안 되면 폴백 인덱스", () => {
      const cfgWithFallback = {
        region: {
          preferred: ["경기도 구리시", "경기도"],
        },
      } as unknown as AppConfig;
      expect(
        regionPriority(
          makeWithTitle("경기도", "안성시 국민임대 예비입주자"),
          cfgWithFallback,
        ),
      ).toBe(1);
    });

    it("title root 너무 짧으면(1자) 매칭 안 함 — 노이즈 방지", () => {
      const shortRootCfg = {
        region: { preferred: ["서울특별시 강구"] }, // 강구 → root="강" (1자)
      } as unknown as AppConfig;
      expect(
        regionPriority(
          makeWithTitle("서울특별시", "강원도 강릉 어쩌고"),
          shortRootCfg,
        ),
      ).toBe(Number.POSITIVE_INFINITY);
    });
  });
});

describe("matchesArea", () => {
  const cfg = {
    filters: { min_area_m2: 30, max_area_m2: 85 },
  } as unknown as AppConfig;

  const make = (min: number, max: number): Announcement =>
    ({ areaM2: { min, max } }) as Announcement;

  it("범위 안이면 통과", () => {
    expect(matchesArea(make(40, 60), cfg)).toBe(true);
  });
  it("일부 겹치면 통과", () => {
    expect(matchesArea(make(80, 100), cfg)).toBe(true);
  });
  it("완전히 큰 평수면 거름", () => {
    expect(matchesArea(make(100, 120), cfg)).toBe(false);
  });
  it("완전히 작은 평수면 거름", () => {
    expect(matchesArea(make(10, 20), cfg)).toBe(false);
  });
  it("areaM2 미정이면 통과", () => {
    expect(matchesArea({} as Announcement, cfg)).toBe(true);
  });
});
