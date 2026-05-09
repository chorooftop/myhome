import { describe, it, expect } from "vitest";
import {
  ddayLabel,
  formatAnnouncement,
  formatAnnouncementListItem,
  formatDailyListChunks,
  formatDailyMessage,
  pickPriorityTags,
  splitChunkSizes,
} from "../src/notify/format";
import type { Announcement } from "../src/types/announcement";

const NOW = new Date("2026-05-09T00:00:00");

const make = (o: Partial<Announcement> = {}): Announcement => ({
  id: o.id ?? "X",
  source: o.source ?? "CHEONGYAK",
  title: o.title ?? "강동 헤리티지",
  supplyType: o.supplyType ?? "APT / 민영",
  eligibilityTags: o.eligibilityTags ?? [],
  region: o.region ?? {
    province: "서울특별시",
    district: "강동구",
    fullAddress: "서울특별시 강동구 천호동",
  },
  units: o.units ?? 100,
  schedule: o.schedule ?? {
    announcedAt: "2026-05-01",
    applyStartAt: "2026-05-15",
    applyEndAt: "2026-05-19",
  },
  status: o.status ?? "OPEN",
  url: o.url ?? "https://www.applyhome.co.kr/x",
});

describe("ddayLabel", () => {
  it("오늘 마감 → D-Day", () => {
    expect(ddayLabel("2026-05-09", NOW)).toBe("D-Day");
  });
  it("미래 마감 → D-N", () => {
    expect(ddayLabel("2026-05-19", NOW)).toBe("D-10");
  });
  it("이미 지난 마감 → D+N(마감)", () => {
    expect(ddayLabel("2026-05-04", NOW)).toBe("D+5(마감)");
  });
  it("undefined → null", () => {
    expect(ddayLabel(undefined, NOW)).toBeNull();
  });
  it("형식 깨진 문자열 → null", () => {
    expect(ddayLabel("not-a-date", NOW)).toBeNull();
  });
});

describe("formatAnnouncement", () => {
  it("title / supplyType / region / D-day / url 4줄 (url 있을 때)", () => {
    const out = formatAnnouncement(make(), { now: NOW });
    expect(out).toContain("▸ 강동 헤리티지");
    expect(out).toContain("APT / 민영");
    expect(out).toContain("서울특별시 강동구");
    expect(out).toContain("D-10");
    expect(out).toContain("https://www.applyhome.co.kr/x");
  });

  it("url 비어있으면 url 줄 생략", () => {
    const out = formatAnnouncement(make({ url: "" }), { now: NOW });
    expect(out.split("\n")).toHaveLength(2);
  });

  it("district 비어있어도 province 만 표기 (LH 케이스)", () => {
    const out = formatAnnouncement(
      make({
        region: { province: "서울특별시", district: "", fullAddress: "서울특별시" },
      }),
      { now: NOW },
    );
    expect(out).toContain("서울특별시");
    expect(out).not.toMatch(/서울특별시\s+\s/); // 더블 스페이스 없음
  });

  it("highlightKeywords 매칭 시 ⭐ prefix", () => {
    const out = formatAnnouncement(
      make({ title: "왕숙 아테라 공공분양주택" }),
      { now: NOW, highlightKeywords: ["왕숙", "다산"] },
    );
    expect(out).toContain("▸ ⭐ 왕숙 아테라");
  });

  it("highlightKeywords 미매칭이면 ⭐ 없음", () => {
    const out = formatAnnouncement(
      make({ title: "강동 헤리티지" }),
      { now: NOW, highlightKeywords: ["왕숙"] },
    );
    expect(out).toContain("▸ 강동 헤리티지");
    expect(out).not.toContain("⭐");
  });
});

describe("formatDailyMessage", () => {
  it("0건이면 '신규 매칭 공고 없음' 메시지", () => {
    const out = formatDailyMessage([], { totalNew: 0, totalMatched: 0, now: NOW });
    expect(out).toContain("[MyHouse 2026-05-09]");
    expect(out).toContain("신규 매칭 공고 없음");
  });

  it("OPEN / UPCOMING 섹션 분리", () => {
    const items = [
      make({ id: "A", title: "A공고", status: "OPEN" }),
      make({ id: "B", title: "B공고", status: "UPCOMING" }),
    ];
    const out = formatDailyMessage(items, { totalNew: 2, totalMatched: 2, now: NOW });
    expect(out).toContain("▣ 접수중 (1)");
    expect(out).toContain("▣ 공고중 (1)");
    expect(out.indexOf("A공고")).toBeLessThan(out.indexOf("B공고"));
  });

  it("헤더에 신규/매칭 카운트", () => {
    const out = formatDailyMessage(
      [make({ id: "A", status: "OPEN" })],
      { totalNew: 1, totalMatched: 5, now: NOW },
    );
    expect(out).toContain("신규 1건 / 매칭 5건");
  });
});

describe("splitChunkSizes (카카오 list 한도 2~5)", () => {
  it("0/1건은 폴백용 사이즈만 (호출자가 text 분기)", () => {
    expect(splitChunkSizes(0)).toEqual([]);
    expect(splitChunkSizes(1)).toEqual([1]);
  });

  it("2~5건은 한 청크", () => {
    expect(splitChunkSizes(2)).toEqual([2]);
    expect(splitChunkSizes(5)).toEqual([5]);
  });

  it("6건 → [4,2] (마지막 1개 방지)", () => {
    expect(splitChunkSizes(6)).toEqual([4, 2]);
  });

  it("11건 → [5,4,2] (앞 청크 채우고 마지막 2개)", () => {
    expect(splitChunkSizes(11)).toEqual([5, 4, 2]);
  });

  it("24건(실측) → [5,5,5,5,4]", () => {
    expect(splitChunkSizes(24)).toEqual([5, 5, 5, 5, 4]);
  });

  it("모든 청크가 1개를 갖지 않음 (반례 제거)", () => {
    for (let n = 2; n <= 30; n++) {
      const sizes = splitChunkSizes(n);
      for (const s of sizes) {
        expect(s).toBeGreaterThanOrEqual(2);
        expect(s).toBeLessThanOrEqual(5);
      }
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(n);
    }
  });
});

describe("formatAnnouncementListItem", () => {
  it("기본 변환 — title/description/link", () => {
    const a = make({
      id: "A",
      title: "강동 헤리티지",
      url: "https://www.applyhome.co.kr/heritage",
    });
    const item = formatAnnouncementListItem(a, { now: NOW });
    expect(item.title).toBe("강동 헤리티지");
    expect(item.description).toContain("APT / 민영");
    expect(item.description).toContain("서울특별시 강동구");
    expect(item.description).toContain("D-10");
    expect(item.link.web_url).toBe("https://www.applyhome.co.kr/heritage");
    expect(item.link.mobile_web_url).toBe(item.link.web_url);
  });

  it("highlightKeywords 매치 시 ⭐ prefix", () => {
    const a = make({ title: "왕숙 아테라 공공분양주택" });
    const item = formatAnnouncementListItem(a, {
      now: NOW,
      highlightKeywords: ["왕숙"],
    });
    expect(item.title.startsWith("⭐ ")).toBe(true);
  });

  it("url 누락 시 fallback", () => {
    const item = formatAnnouncementListItem(make({ url: "" }), { now: NOW });
    expect(item.link.web_url).toBe("https://www.applyhome.co.kr");
  });

  it("title 200자 초과 시 잘라냄", () => {
    const item = formatAnnouncementListItem(make({ title: "가".repeat(300) }));
    expect(item.title.length).toBeLessThanOrEqual(200);
  });
});

describe("formatDailyListChunks", () => {
  const items5 = Array.from({ length: 5 }, (_, i) =>
    make({ id: `A${i}`, title: `공고 ${i}` }),
  );

  it("2건 미만은 throw (호출자 text 분기 필수)", () => {
    expect(() =>
      formatDailyListChunks([], { totalNew: 0, totalMatched: 0, now: NOW }),
    ).toThrow();
    expect(() =>
      formatDailyListChunks([items5[0]], {
        totalNew: 1,
        totalMatched: 1,
        now: NOW,
      }),
    ).toThrow();
  });

  it("5건은 1청크", () => {
    const chunks = formatDailyListChunks(items5, {
      totalNew: 5,
      totalMatched: 5,
      now: NOW,
    });
    expect(chunks).toHaveLength(1);
    expect(chunks[0].contents).toHaveLength(5);
    expect(chunks[0].header_title).toContain("MyHouse 2026-05-09");
    expect(chunks[0].header_title).toContain("신규 5/매칭 5");
    expect(chunks[0].header_title).not.toContain("(1/");
  });

  it("6건은 [4,2] 청크 + (i/n) 카운터", () => {
    const items6 = Array.from({ length: 6 }, (_, i) =>
      make({ id: `B${i}`, title: `공고 ${i}` }),
    );
    const chunks = formatDailyListChunks(items6, {
      totalNew: 6,
      totalMatched: 6,
      now: NOW,
    });
    expect(chunks).toHaveLength(2);
    expect(chunks[0].contents).toHaveLength(4);
    expect(chunks[1].contents).toHaveLength(2);
    expect(chunks[0].header_title).toContain("(1/2)");
    expect(chunks[1].header_title).toContain("(2/2)");
    expect(chunks[1].header_title).not.toContain("신규"); // 첫 청크에만 카운트
  });

  it("모든 청크의 contents 가 카카오 한도(2~5) 안에 있음", () => {
    const items24 = Array.from({ length: 24 }, (_, i) =>
      make({ id: `C${i}`, title: `공고 ${i}` }),
    );
    const chunks = formatDailyListChunks(items24, {
      totalNew: 24,
      totalMatched: 24,
      now: NOW,
    });
    for (const c of chunks) {
      expect(c.contents.length).toBeGreaterThanOrEqual(2);
      expect(c.contents.length).toBeLessThanOrEqual(5);
    }
    const total = chunks.reduce((sum, c) => sum + c.contents.length, 0);
    expect(total).toBe(24);
  });
});

describe("pickPriorityTags", () => {
  it("우선순위 첫째 (분양가상한제) 가 가장 먼저", () => {
    expect(pickPriorityTags(["조정대상지역", "분양가상한제"])).toEqual([
      "분양가상한제",
      "조정대상지역",
    ]);
  });

  it("우선순위 외 태그는 뒤로", () => {
    const out = pickPriorityTags(["무순위", "분양가상한제", "공공주택지구"], 3);
    expect(out[0]).toBe("분양가상한제");
    expect(out[1]).toBe("공공주택지구");
    expect(out[2]).toBe("무순위");
  });

  it("limit 으로 잘라냄 (default 2)", () => {
    expect(
      pickPriorityTags(["분양가상한제", "조정대상지역", "투기과열지구"]),
    ).toHaveLength(2);
  });

  it("빈 배열은 빈 배열", () => {
    expect(pickPriorityTags([])).toEqual([]);
  });
});

describe("description 에 priority tag 노출", () => {
  it("formatAnnouncement: meta 끝에 태그 segment", () => {
    const a = make({
      eligibilityTags: ["분양가상한제", "조정대상지역", "정비사업"],
    });
    const out = formatAnnouncement(a, { now: NOW });
    expect(out).toContain("분양가상한제·조정대상지역");
    expect(out).not.toContain("정비사업"); // limit=2
  });

  it("formatAnnouncementListItem: description 끝에 태그", () => {
    const a = make({ eligibilityTags: ["분양가상한제"] });
    const item = formatAnnouncementListItem(a, { now: NOW });
    expect(item.description).toContain("분양가상한제");
  });

  it("eligibilityTags 빈 배열 → 태그 segment 없음 (기존 형식 유지)", () => {
    const a = make({ eligibilityTags: [] });
    const out = formatAnnouncement(a, { now: NOW });
    // tag 가 없으면 trailing " · " 도 없어야 함
    expect(out).not.toMatch(/D-\d+ · $/m);
  });
});
