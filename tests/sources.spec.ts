import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  buildAptDetailUrl,
  buildLhCenterNoticeUrl,
  buildLhLeaseNoticeUrl,
  buildPblPvtRentUrl,
  buildRemndrUrl,
  buildUrbtyOfctlUrl,
  extractItems,
  formatCompactDate,
  formatIsoDate,
} from "../src/sources/dataGoKr";

const ORIGINAL_KEY = process.env.DATA_GO_KR_KEY;

beforeAll(() => {
  process.env.DATA_GO_KR_KEY = "TESTKEY+123/abc=";
});

afterAll(() => {
  if (ORIGINAL_KEY === undefined) {
    delete process.env.DATA_GO_KR_KEY;
  } else {
    process.env.DATA_GO_KR_KEY = ORIGINAL_KEY;
  }
});

describe("formatIsoDate / formatCompactDate", () => {
  const d = new Date("2026-03-09T00:00:00Z");

  it("formatIsoDate → YYYY-MM-DD", () => {
    expect(formatIsoDate(d)).toBe("2026-03-09");
  });

  it("formatCompactDate → YYYYMMDD", () => {
    expect(formatCompactDate(d)).toBe("20260309");
  });
});

describe("buildAptDetailUrl (15098547 op1)", () => {
  const since = new Date("2026-03-09T00:00:00Z");

  it("필수 query 가 모두 포함된다", () => {
    const url = buildAptDetailUrl({ since, addressLike: "서울" });
    expect(url).toContain("api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail");
    expect(url).toContain("serviceKey=TESTKEY%2B123%2Fabc%3D");
    expect(url).toContain("page=1");
    expect(url).toContain("perPage=200");
    expect(url).toContain("returnType=JSON");
  });

  it("RCRIT_PBLANC_DE GTE 필터가 cond[FIELD::OP] 형태로 인코딩된다", () => {
    const url = buildAptDetailUrl({ since, addressLike: "서울" });
    expect(url).toContain("cond%5BRCRIT_PBLANC_DE%3A%3AGTE%5D=2026-03-09");
  });

  it("HSSPLY_ADRES LIKE 가 한글 인코딩되어 포함된다", () => {
    const url = buildAptDetailUrl({ since, addressLike: "서울" });
    // "서울" = %EC%84%9C%EC%9A%B8
    expect(url).toContain("cond%5BHSSPLY_ADRES%3A%3ALIKE%5D=%EC%84%9C%EC%9A%B8");
  });

  it("houseSecd 옵션이 있으면 cond[HOUSE_SECD::EQ] 추가", () => {
    const url = buildAptDetailUrl({ since, houseSecd: "10" });
    expect(url).toContain("cond%5BHOUSE_SECD%3A%3AEQ%5D=10");
  });

  it("houseSecd 옵션이 없으면 cond[HOUSE_SECD::EQ] 누락", () => {
    const url = buildAptDetailUrl({ since });
    expect(url).not.toContain("HOUSE_SECD");
  });
});

describe("청약홈 op2/op3/op4 URL 빌더 — 엔드포인트 분기", () => {
  const since = new Date("2026-03-09T00:00:00Z");

  it("op2 = getUrbtyOfctlLttotPblancDetail", () => {
    expect(buildUrbtyOfctlUrl({ since })).toContain("getUrbtyOfctlLttotPblancDetail");
  });
  it("op3 = getRemndrLttotPblancDetail", () => {
    expect(buildRemndrUrl({ since })).toContain("getRemndrLttotPblancDetail");
  });
  it("op4 = getPblPvtRentLttotPblancDetail", () => {
    expect(buildPblPvtRentUrl({ since })).toContain("getPblPvtRentLttotPblancDetail");
  });

  it("op4 RCRIT_PBLANC_DE GTE 는 YYYYMMDD 포맷 (op1/op3 의 YYYY-MM-DD 와 다름)", () => {
    const url = buildPblPvtRentUrl({ since });
    expect(url).toContain("cond%5BRCRIT_PBLANC_DE%3A%3AGTE%5D=20260309");
    expect(url).not.toContain("cond%5BRCRIT_PBLANC_DE%3A%3AGTE%5D=2026-03-09");
  });
});

describe("buildLhLeaseNoticeUrl (15058530)", () => {
  const since = new Date("2026-03-09T00:00:00Z");
  const until = new Date("2026-05-09T00:00:00Z");

  it("엔드포인트와 핵심 파라미터", () => {
    const url = buildLhLeaseNoticeUrl({
      since,
      until,
      cnpCd: "11",
      uppAisTpCd: "06",
    });
    expect(url).toContain("apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1");
    expect(url).toContain("PG_SZ=50");
    expect(url).toContain("PAGE=1");
    expect(url).toContain("PAN_ST_DT=20260309");
    expect(url).toContain("PAN_ED_DT=20260509");
    expect(url).toContain("CNP_CD=11");
    expect(url).toContain("UPP_AIS_TP_CD=06");
  });

  it("serviceKey 가 URL Encode 된다", () => {
    const url = buildLhLeaseNoticeUrl({ since });
    expect(url).toContain("serviceKey=TESTKEY%2B123%2Fabc%3D");
  });

  it("PAN_SS 옵션 전달", () => {
    const url = buildLhLeaseNoticeUrl({ since, panSs: "접수중" });
    // "접수중" = %EC%A0%91%EC%88%98%EC%A4%91
    expect(url).toContain("PAN_SS=%EC%A0%91%EC%88%98%EC%A4%91");
  });
});

describe("buildLhCenterNoticeUrl (15058222)", () => {
  const since = new Date("2026-03-09T00:00:00Z");
  const until = new Date("2026-05-09T00:00:00Z");

  it("엔드포인트와 ISO 날짜 (YYYY-MM-DD) 사용", () => {
    const url = buildLhCenterNoticeUrl({ since, until });
    expect(url).toContain("apis.data.go.kr/B552555/lhNoticeInfo1/getNoticeInfo1");
    expect(url).toContain("SCH_ST_DT=2026-03-09");
    expect(url).toContain("SCH_ED_DT=2026-05-09");
  });

  it("aisTpCds 4개까지 슬롯 분배", () => {
    const url = buildLhCenterNoticeUrl({
      since,
      aisTpCds: ["17", "26", "36", "10"],
    });
    expect(url).toContain("AIS_TP_CD=17");
    expect(url).toContain("AIS_TP_CD_INT=26");
    expect(url).toContain("AIS_TP_CD_INT2=36");
    expect(url).toContain("AIS_TP_CD_INT3=10");
  });

  it("aisTpCds 5번째는 무시된다", () => {
    const url = buildLhCenterNoticeUrl({
      since,
      aisTpCds: ["17", "26", "36", "10", "99"],
    });
    expect(url).not.toContain("=99");
  });
});

describe("extractItems — wrapper 분기", () => {
  it("odcloud 표준 { data: [...] }", () => {
    expect(extractItems({ data: [{ a: 1 }, { a: 2 }], totalCount: 2 })).toHaveLength(2);
  });

  it("LH 분양임대 패턴 [{dsSch:[]}, {dsList:[...], resHeader:[]}]", () => {
    const items = extractItems([
      { dsSch: [{ PG_SZ: "50" }] },
      {
        dsList: [
          { PAN_ID: "1", PAN_NM: "공고1" },
          { PAN_ID: "2", PAN_NM: "공고2" },
        ],
        resHeader: [{ RS_DTTM: "20260509", SS_CODE: "Y" }],
      },
    ]);
    expect(items).toHaveLength(2);
    expect((items[0] as { PAN_NM: string }).PAN_NM).toBe("공고1");
  });

  it("LH 응답에 dsList 가 없으면 평면 배열 fallback", () => {
    const items = extractItems([{ dsSch: [] }, { resHeader: [] }]);
    // dsList 없음 → 원 배열 그대로 (fallback). 이후 normalize 가 PAN_NM 부재로 모두 null 반환.
    expect(items).toHaveLength(2);
  });

  it("LH REST 표준 { response: { body: { items: [...] } } }", () => {
    expect(
      extractItems({ response: { body: { items: [{ b: 1 }] } } }),
    ).toHaveLength(1);
  });

  it("LH 변형 { response: { body: { items: { item: [...] } } } }", () => {
    expect(
      extractItems({ response: { body: { items: { item: [{ c: 1 }, { c: 2 }] } } } }),
    ).toHaveLength(2);
  });

  it("LH 단일 객체 { response: { body: { items: { item: {} } } } }", () => {
    expect(
      extractItems({ response: { body: { items: { item: { c: 1 } } } } }),
    ).toHaveLength(1);
  });

  it("평면 배열도 허용", () => {
    expect(extractItems([{ x: 1 }])).toHaveLength(1);
  });

  it("알 수 없는 형태는 빈 배열", () => {
    expect(extractItems(null)).toHaveLength(0);
    expect(extractItems({ unknown: true })).toHaveLength(0);
  });
});

describe("readServiceKey 가드", () => {
  it("DATA_GO_KR_KEY 미설정 시 buildAptDetailUrl 가 throw", () => {
    const saved = process.env.DATA_GO_KR_KEY;
    delete process.env.DATA_GO_KR_KEY;
    expect(() => buildAptDetailUrl({ since: new Date("2026-03-09Z") })).toThrow(
      /DATA_GO_KR_KEY/,
    );
    process.env.DATA_GO_KR_KEY = saved;
  });
});
