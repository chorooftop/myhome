import { describe, it, expect } from "vitest";
import { chunkText } from "../src/notify/kakao";

describe("chunkText (카카오 200자 라인 단위 분할)", () => {
  it("max 이하 텍스트는 그대로 1개 chunk", () => {
    expect(chunkText("hello", 200)).toEqual(["hello"]);
  });

  it("라인 경계에서 분할", () => {
    const lines = ["a".repeat(50), "b".repeat(50), "c".repeat(50), "d".repeat(50)];
    const text = lines.join("\n");
    const chunks = chunkText(text, 110); // 두 라인 + \n 정도
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(110);
      // 라인이 잘리지 않고 a/b/c/d 한 글자만으로 구성되어야 함
      for (const line of c.split("\n")) {
        expect(/^(a+|b+|c+|d+)$/.test(line)).toBe(true);
      }
    }
    // 합쳐서 원본 복원 가능
    expect(chunks.join("\n")).toBe(text);
  });

  it("실제 공고 메시지처럼 이모지·여러줄 케이스 — 공고 단위 보존", () => {
    const text = [
      "🏠 [MyHouse 2026-05-09] 신규 3건 / 매칭 3건",
      "",
      "▣ 공고중 (3)",
      "▸ 왕숙 아테라 공공분양주택(본청약)",
      "   APT / 국민 · 경기도 남양주시 · D-19",
      "   https://www.applyhome.co.kr/very/long/url/that/keeps/going",
      "▸ 서울가좌 행복주택",
      "   행복주택 · 서울특별시 · D-12",
      "   https://apply.lh.or.kr/abc",
    ].join("\n");
    const chunks = chunkText(text, 150);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(150);
    // ▸ 로 시작하는 공고가 라인 중간에 끊기지 않음 (각 chunk 내부는 완전한 라인들로 구성)
    for (const c of chunks) {
      expect(c.endsWith("…")).toBe(false);
    }
  });

  it("한 라인이 max 초과면 어쩔 수 없이 char 분할", () => {
    const longLine = "x".repeat(500);
    const chunks = chunkText(longLine, 100);
    expect(chunks.length).toBe(5);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(100);
  });
});
