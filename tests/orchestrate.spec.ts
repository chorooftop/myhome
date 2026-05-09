import { describe, it, expect } from "vitest";
import {
  dedupeById,
  dedupeBySimilarTitle,
  resolveSinceDays,
} from "../src/orchestrate/fetchAll";
import {
  applyFilters,
  matchesSupplyType,
  passesKeywordFilter,
} from "../src/orchestrate/applyFilters";
import type { Announcement } from "../src/types/announcement";
import type { AppConfig } from "../src/config/schema";

const FAR_FUTURE = "2099-12-31";

const baseConfig = {
  user: {
    name: "test",
    birth_date: "1996-04-04",
    household_size: 1,
    marital_status: "single" as const,
    has_owned_house: false,
    current_residence: {
      province: "서울특별시",
      district: "강동구",
      moved_in_at: "2024-01-04",
    },
  },
  eligibility: ["청년_매입임대"],
  supply_types: ["공공임대_행복주택", "매입임대_청년"],
  region: {
    anchor: { address: "서울특별시 강동구 천호동", lat: null, lng: null },
    preferred: ["서울특별시 강동구", "서울특별시"],
    max_distance_km: 30,
  },
  filters: {
    min_area_m2: 0,
    max_area_m2: 999,
    exclude_keywords: [],
    include_keywords: [],
  },
  notification: {
    channel: "kakao" as const,
    schedule_cron: "0 10 * * *",
    timezone: "Asia/Seoul",
    remind_before_days: [3, 1],
  },
} as AppConfig;

const make = (overrides: Partial<Announcement>): Announcement => ({
  id: overrides.id ?? "ID-1",
  source: overrides.source ?? "CHEONGYAK",
  title: overrides.title ?? "샘플 공고",
  supplyType: overrides.supplyType ?? "APT / 민영",
  eligibilityTags: overrides.eligibilityTags ?? [],
  region: overrides.region ?? {
    province: "서울특별시",
    district: "강동구",
    fullAddress: "서울특별시 강동구 천호동",
  },
  units: overrides.units ?? 100,
  schedule: overrides.schedule ?? {
    announcedAt: "2026-04-01",
    applyStartAt: "2026-05-01",
    applyEndAt: FAR_FUTURE,
  },
  status: overrides.status ?? "OPEN",
  url: overrides.url ?? "https://example.com",
});

describe("resolveSinceDays", () => {
  it("기본값: default 60일, op4 14일", () => {
    expect(resolveSinceDays()).toEqual({ default: 60, op4: 14 });
  });

  it("sinceDays 만 지정해도 op4 는 default 14 유지", () => {
    expect(resolveSinceDays({ sinceDays: 30 })).toEqual({
      default: 30,
      op4: 14,
    });
  });

  it("op4SinceDays 만 지정해도 default 는 60 유지", () => {
    expect(resolveSinceDays({ op4SinceDays: 7 })).toEqual({
      default: 60,
      op4: 7,
    });
  });

  it("두 값 모두 지정 시 각각 반영", () => {
    expect(resolveSinceDays({ sinceDays: 90, op4SinceDays: 21 })).toEqual({
      default: 90,
      op4: 21,
    });
  });
});

describe("dedupeById", () => {
  it("같은 id 면 첫 번째만 유지", () => {
    const a = make({ id: "X", title: "first" });
    const b = make({ id: "X", title: "second" });
    const c = make({ id: "Y", title: "other" });
    const out = dedupeById([a, b, c]);
    expect(out).toHaveLength(2);
    expect(out[0].title).toBe("first");
    expect(out[1].title).toBe("other");
  });

  it("빈 배열은 빈 배열", () => {
    expect(dedupeById([])).toHaveLength(0);
  });
});

describe("dedupeBySimilarTitle", () => {
  it("정정공고/원공고 페어는 announcedAt 더 최신 우선", () => {
    const original = make({
      id: "1",
      source: "LH",
      title: "대곡역 롯데캐슬 엘클라씨 행복주택 입주자 모집 공고",
      schedule: { announcedAt: "2026-04-30" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    const correction = make({
      id: "2",
      source: "LH",
      title: "[정정공고]대곡역 롯데캐슬 엘클라씨 행복주택 입주자 모집 공고",
      schedule: { announcedAt: "2026-05-02" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    const out = dedupeBySimilarTitle([original, correction]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("2");
  });

  it("announcedAt 같으면 정정공고 우선", () => {
    const original = make({
      id: "1",
      source: "LH",
      title: "행복주택 모집공고",
      schedule: { announcedAt: "2026-04-30" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    const correction = make({
      id: "2",
      source: "LH",
      title: "[정정공고]행복주택 모집공고",
      schedule: { announcedAt: "2026-04-30" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    expect(dedupeBySimilarTitle([original, correction])[0].id).toBe("2");
    expect(dedupeBySimilarTitle([correction, original])[0].id).toBe("2");
  });

  it("(2026.04.30) 같은 날짜 꼬리표는 정규화 후 같은 키", () => {
    const a = make({
      id: "1",
      source: "LH",
      title: "구리,남양주시 행복주택 예비입주자모집(26.04.30공고)",
      schedule: { announcedAt: "2026-04-30" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    const b = make({
      id: "2",
      source: "LH",
      title: "구리,남양주시 행복주택 예비입주자모집",
      schedule: { announcedAt: "2026-04-30" },
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    expect(dedupeBySimilarTitle([a, b])).toHaveLength(1);
  });

  it("source 다르면 dedupe 안 함", () => {
    const a = make({
      id: "1",
      source: "LH",
      title: "행복주택",
      region: { province: "서울특별시", district: "", fullAddress: "서울특별시" },
    });
    const b = make({
      id: "2",
      source: "CHEONGYAK",
      title: "행복주택",
      region: { province: "서울특별시", district: "", fullAddress: "서울특별시" },
    });
    expect(dedupeBySimilarTitle([a, b])).toHaveLength(2);
  });

  it("province 다르면 dedupe 안 함", () => {
    const a = make({
      id: "1",
      source: "LH",
      title: "행복주택",
      region: { province: "서울특별시", district: "", fullAddress: "서울특별시" },
    });
    const b = make({
      id: "2",
      source: "LH",
      title: "행복주택",
      region: { province: "경기도", district: "", fullAddress: "경기도" },
    });
    expect(dedupeBySimilarTitle([a, b])).toHaveLength(2);
  });
});

describe("matchesSupplyType", () => {
  it("supply_types 가 비어있으면 통과", () => {
    const cfg = { ...baseConfig, supply_types: [] } as AppConfig;
    expect(matchesSupplyType(make({ supplyType: "랜덤" }), cfg)).toBe(true);
  });

  it("'공공임대_행복주택' 매칭 → supplyType 의 '행복주택' 키워드", () => {
    expect(
      matchesSupplyType(make({ supplyType: "행복주택" }), baseConfig),
    ).toBe(true);
  });

  it("'매입임대_청년' 매칭 → supplyType 의 '매입임대' 키워드", () => {
    expect(
      matchesSupplyType(make({ supplyType: "매입임대" }), baseConfig),
    ).toBe(true);
  });

  it("title 안에 키워드가 있어도 매칭", () => {
    expect(
      matchesSupplyType(
        make({ supplyType: "기타", title: "서울가좌 행복주택 모집공고" }),
        baseConfig,
      ),
    ).toBe(true);
  });

  it("eligibilityTags 안의 키워드도 매칭", () => {
    expect(
      matchesSupplyType(
        make({ supplyType: "기타", eligibilityTags: ["행복주택"] }),
        baseConfig,
      ),
    ).toBe(true);
  });

  it("매칭 키워드 없으면 fail", () => {
    expect(
      matchesSupplyType(make({ supplyType: "분양주택", title: "그냥 APT" }), baseConfig),
    ).toBe(false);
  });
});

describe("passesKeywordFilter", () => {
  it("exclude_keywords 가 title 에 포함되면 fail", () => {
    const cfg = {
      ...baseConfig,
      filters: { ...baseConfig.filters, exclude_keywords: ["오피스텔"] },
    } as AppConfig;
    expect(
      passesKeywordFilter(make({ title: "강동 오피스텔 분양" }), cfg),
    ).toBe(false);
  });

  it("exclude 비어있으면 통과", () => {
    expect(passesKeywordFilter(make({ title: "아무거나" }), baseConfig)).toBe(true);
  });
});

describe("applyFilters", () => {
  it("CLOSED 상태 기본 제외", () => {
    const items = [
      make({ id: "A", supplyType: "행복주택", status: "OPEN" }),
      make({ id: "B", supplyType: "행복주택", status: "CLOSED" }),
    ];
    const out = applyFilters(items, baseConfig);
    expect(out.map((x) => x.id)).toEqual(["A"]);
  });

  it("excludeClosed=false 면 CLOSED 도 통과", () => {
    const items = [
      make({ id: "A", supplyType: "행복주택", status: "OPEN" }),
      make({ id: "B", supplyType: "행복주택", status: "CLOSED" }),
    ];
    const out = applyFilters(items, baseConfig, { excludeClosed: false });
    expect(out.map((x) => x.id).sort()).toEqual(["A", "B"]);
  });

  it("region preferred 에 안 잡히면 제외", () => {
    const items = [
      make({
        id: "X",
        supplyType: "행복주택",
        region: { province: "부산광역시", district: "해운대구", fullAddress: "부산광역시 해운대구" },
      }),
    ];
    expect(applyFilters(items, baseConfig)).toHaveLength(0);
  });

  it("supply_type 매칭 안 되면 제외", () => {
    const items = [
      make({ id: "X", supplyType: "그냥 분양", title: "민영 APT" }),
    ];
    expect(applyFilters(items, baseConfig)).toHaveLength(0);
  });

  it("exclude_keywords 매칭 시 제외", () => {
    const cfg = {
      ...baseConfig,
      filters: { ...baseConfig.filters, exclude_keywords: ["오피스텔"] },
    } as AppConfig;
    const items = [
      make({ id: "A", supplyType: "행복주택", title: "강동 오피스텔" }),
      make({ id: "B", supplyType: "행복주택", title: "강동 행복주택" }),
    ];
    const out = applyFilters(items, cfg);
    expect(out.map((x) => x.id)).toEqual(["B"]);
  });

  it("LH 처럼 district 가 비어있어도 province 폴백 매칭으로 통과", () => {
    const items = [
      make({
        id: "L1",
        supplyType: "행복주택",
        region: { province: "서울특별시", district: "", fullAddress: "서울특별시" },
      }),
    ];
    expect(applyFilters(items, baseConfig)).toHaveLength(1);
  });
});
