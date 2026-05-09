import { describe, it, expect } from "vitest";
import {
  extractAptFlagTags,
  fromCheongyakAptDetail,
  fromCheongyakPblPvtRent,
  fromCheongyakRemndr,
  fromCheongyakUrbtyOfctl,
  fromLhCenterNotice,
  fromLhLeaseNotice,
} from "../src/normalize/toAnnouncement";

const FAR_FUTURE = "2099-12-31";
const FAR_PAST = "2000-01-01";

describe("fromCheongyakAptDetail (15098547 op1)", () => {
  const sample = {
    HOUSE_MANAGE_NO: "2026000001",
    PBLANC_NO: "2026000123",
    HOUSE_NM: "강동 헤리티지",
    HOUSE_SECD_NM: "APT",
    HOUSE_DTL_SECD_NM: "민영",
    SUBSCRPT_AREA_CODE_NM: "서울특별시",
    HSSPLY_ADRES: "서울특별시 강동구 천호동 168",
    TOT_SUPLY_HSHLDCO: "1,234",
    RCRIT_PBLANC_DE: "2026-04-01",
    RCEPT_BGNDE: FAR_FUTURE,
    RCEPT_ENDDE: FAR_FUTURE,
    PBLANC_URL: "https://www.applyhome.co.kr/abc",
  };

  it("필수 필드를 매핑한다", () => {
    const a = fromCheongyakAptDetail(sample);
    expect(a).not.toBeNull();
    expect(a!.title).toBe("강동 헤리티지");
    expect(a!.source).toBe("CHEONGYAK");
    expect(a!.id).toBe("CHEONGYAK-APT-2026000001-2026000123");
    expect(a!.supplyType).toBe("APT / 민영");
    expect(a!.units).toBe(1234);
    expect(a!.url).toBe("https://www.applyhome.co.kr/abc");
  });

  it("HSSPLY_ADRES 를 province / district / dong 으로 분해", () => {
    const a = fromCheongyakAptDetail(sample);
    expect(a!.region.province).toBe("서울특별시");
    expect(a!.region.district).toBe("강동구");
    expect(a!.region.dong).toBe("천호동");
    expect(a!.region.fullAddress).toContain("강동구");
  });

  it("RCRIT_PBLANC_DE → schedule.announcedAt", () => {
    const a = fromCheongyakAptDetail(sample);
    expect(a!.schedule.announcedAt).toBe("2026-04-01");
    expect(a!.schedule.applyStartAt).toBe(FAR_FUTURE);
    expect(a!.schedule.applyEndAt).toBe(FAR_FUTURE);
  });

  it("미래 일정 → UPCOMING", () => {
    const a = fromCheongyakAptDetail(sample);
    expect(a!.status).toBe("UPCOMING");
  });

  it("과거 종료일 → CLOSED", () => {
    const a = fromCheongyakAptDetail({ ...sample, RCEPT_BGNDE: FAR_PAST, RCEPT_ENDDE: FAR_PAST });
    expect(a!.status).toBe("CLOSED");
  });

  it("HOUSE_NM 누락 시 null", () => {
    expect(fromCheongyakAptDetail({ ...sample, HOUSE_NM: "" })).toBeNull();
    expect(fromCheongyakAptDetail({ ...sample, HOUSE_NM: undefined })).toBeNull();
  });

  it("객체 아닌 입력 → null", () => {
    expect(fromCheongyakAptDetail(null)).toBeNull();
    expect(fromCheongyakAptDetail("string")).toBeNull();
  });

  it("YYYYMMDD 압축 날짜도 ISO 로 정규화", () => {
    const a = fromCheongyakAptDetail({
      ...sample,
      RCRIT_PBLANC_DE: "20260401",
    });
    expect(a!.schedule.announcedAt).toBe("2026-04-01");
  });

  it("GNRL_RNK1_CRSPAREA 폴백 적용", () => {
    const a = fromCheongyakAptDetail({
      ...sample,
      RCEPT_BGNDE: undefined,
      RCEPT_ENDDE: undefined,
      GNRL_RNK1_CRSPAREA_RCPTDE: "2099-06-01",
      GNRL_RNK1_CRSPAREA_ENDDE: "2099-06-03",
    });
    expect(a!.schedule.applyStartAt).toBe("2099-06-01");
    expect(a!.schedule.applyEndAt).toBe("2099-06-03");
  });

  it("8개 자격 플래그 → eligibilityTags 자동 부여 (Y 만)", () => {
    const a = fromCheongyakAptDetail({
      ...sample,
      PARCPRC_ULS_AT: "Y",
      MDAT_TRGET_AREA_SECD: "Y",
      SPECLT_RDN_EARTH_AT: "N",
      LRSCL_BLDLND_AT: "Y",
      PUBLIC_HOUSE_EARTH_AT: "N",
      PUBLIC_HOUSE_SPCLW_APPLC_AT: "Y",
      IMPRMN_BSNS_AT: "N",
      NPLN_PRVOPR_PUBLIC_HOUSE_AT: "N",
    });
    expect(a!.eligibilityTags).toEqual([
      "분양가상한제",
      "조정대상지역",
      "대규모택지",
      "공공주택특별법",
    ]);
  });

  it("플래그 누락 시 eligibilityTags 빈 배열", () => {
    const a = fromCheongyakAptDetail(sample);
    expect(a!.eligibilityTags).toEqual([]);
  });
});

describe("extractAptFlagTags", () => {
  it("모든 8개 Y 인 케이스", () => {
    const tags = extractAptFlagTags({
      PARCPRC_ULS_AT: "Y",
      MDAT_TRGET_AREA_SECD: "Y",
      SPECLT_RDN_EARTH_AT: "Y",
      LRSCL_BLDLND_AT: "Y",
      PUBLIC_HOUSE_EARTH_AT: "Y",
      PUBLIC_HOUSE_SPCLW_APPLC_AT: "Y",
      IMPRMN_BSNS_AT: "Y",
      NPLN_PRVOPR_PUBLIC_HOUSE_AT: "Y",
    });
    expect(tags).toHaveLength(8);
    expect(tags[0]).toBe("분양가상한제"); // 우선순위 첫째
  });

  it("모든 N 또는 누락이면 빈 배열", () => {
    expect(extractAptFlagTags({})).toEqual([]);
    expect(
      extractAptFlagTags({ PARCPRC_ULS_AT: "N", MDAT_TRGET_AREA_SECD: "N" }),
    ).toEqual([]);
  });

  it("Y/N 외 값은 N 으로 간주", () => {
    expect(extractAptFlagTags({ PARCPRC_ULS_AT: "y" })).toEqual([]); // 소문자 y 는 매칭 X (asString trim 만)
    expect(extractAptFlagTags({ PARCPRC_ULS_AT: null })).toEqual([]);
  });
});

describe("fromCheongyakUrbtyOfctl (op2)", () => {
  it("op1 과 동일 구조 가정 → CHEONGYAK-URBTY id prefix", () => {
    const a = fromCheongyakUrbtyOfctl({
      HOUSE_MANAGE_NO: "2026000001",
      PBLANC_NO: "2026000123",
      HOUSE_NM: "샘플 오피스텔",
      RCRIT_PBLANC_DE: "2026-04-01",
      HSSPLY_ADRES: "서울특별시 강동구",
    });
    expect(a!.id.startsWith("CHEONGYAK-URBTY-")).toBe(true);
    expect(a!.title).toBe("샘플 오피스텔");
  });
});

describe("fromCheongyakRemndr (op3) — 잔여세대 전용 필드", () => {
  // 실 응답 기반: GNRL_RCEPT_BGNDE/ENDDE 가 일반 접수일 (op1 의 RCEPT_BGNDE 와 다름)
  const sample = {
    HOUSE_MANAGE_NO: "2026930016",
    PBLANC_NO: "2026930016",
    HOUSE_NM: "용산 호반써밋 에이디션",
    HOUSE_SECD_NM: "불법행위 재공급",
    SUBSCRPT_AREA_CODE_NM: "서울",
    HSSPLY_ADRES: "서울특별시 용산구 한강대로 66",
    RCRIT_PBLANC_DE: "2026-05-13",
    GNRL_RCEPT_BGNDE: FAR_FUTURE,
    GNRL_RCEPT_ENDDE: FAR_FUTURE,
    PBLANC_URL: "https://www.applyhome.co.kr/x",
  };

  it("GNRL_RCEPT_BGNDE/ENDDE → schedule.applyStart/EndAt", () => {
    const a = fromCheongyakRemndr(sample);
    expect(a!.schedule.applyStartAt).toBe(FAR_FUTURE);
    expect(a!.schedule.applyEndAt).toBe(FAR_FUTURE);
  });

  it("supplyType = HOUSE_SECD_NM (불법행위 재공급)", () => {
    const a = fromCheongyakRemndr(sample);
    expect(a!.supplyType).toBe("불법행위 재공급");
  });

  it("eligibilityTags 에 '무순위' 포함", () => {
    const a = fromCheongyakRemndr(sample);
    expect(a!.eligibilityTags).toContain("무순위");
  });

  it("CHEONGYAK-REMNDR id prefix", () => {
    const a = fromCheongyakRemndr(sample);
    expect(a!.id).toBe("CHEONGYAK-REMNDR-2026930016-2026930016");
  });

  it("HOUSE_NM 누락 시 null", () => {
    expect(fromCheongyakRemndr({ ...sample, HOUSE_NM: undefined })).toBeNull();
  });
});

describe("fromCheongyakPblPvtRent (op4) — 공공지원민간임대 전용 필드", () => {
  // 실 응답: HOUSE_DETAIL_SECD_NM (op1 의 HOUSE_DTL_SECD_NM 와 다름),
  // 일반 접수일이 SUBSCRPT_RCEPT_*.
  const sample = {
    HOUSE_MANAGE_NO: "2026850025",
    PBLANC_NO: "2026850025",
    HOUSE_NM: "서면 지원 더뷰 드림아파트",
    HOUSE_SECD_NM: "공공지원민간임대",
    HOUSE_DETAIL_SECD_NM: "공공지원민간임대",
    SUBSCRPT_AREA_CODE_NM: "부산",
    HSSPLY_ADRES: "부산광역시 부산진구 부전동 390-1",
    RCRIT_PBLANC_DE: "20260401",
    SUBSCRPT_RCEPT_BGNDE: "20991231",
    SUBSCRPT_RCEPT_ENDDE: "20991231",
    PBLANC_URL: "https://www.applyhome.co.kr/y",
  };

  it("supplyType = HOUSE_SECD_NM / HOUSE_DETAIL_SECD_NM 결합", () => {
    const a = fromCheongyakPblPvtRent(sample);
    expect(a!.supplyType).toBe("공공지원민간임대 / 공공지원민간임대");
  });

  it("YYYYMMDD 압축 RCRIT_PBLANC_DE 정규화", () => {
    const a = fromCheongyakPblPvtRent(sample);
    expect(a!.schedule.announcedAt).toBe("2026-04-01");
  });

  it("SUBSCRPT_RCEPT_BGNDE/ENDDE → schedule.applyStart/EndAt", () => {
    const a = fromCheongyakPblPvtRent(sample);
    expect(a!.schedule.applyStartAt).toBe("2099-12-31");
    expect(a!.schedule.applyEndAt).toBe("2099-12-31");
  });

  it("eligibilityTags 에 '공공지원민간임대' 포함", () => {
    const a = fromCheongyakPblPvtRent(sample);
    expect(a!.eligibilityTags).toContain("공공지원민간임대");
  });

  it("CHEONGYAK-PBLPVT id prefix", () => {
    const a = fromCheongyakPblPvtRent(sample);
    expect(a!.id).toBe("CHEONGYAK-PBLPVT-2026850025-2026850025");
  });

  it("HOUSE_DETAIL_SECD_NM 부재 시 supplyType 폴백", () => {
    const a = fromCheongyakPblPvtRent({
      ...sample,
      HOUSE_SECD_NM: undefined,
      HOUSE_DETAIL_SECD_NM: undefined,
    });
    expect(a!.supplyType).toBe("공공지원민간임대");
  });
});

describe("fromLhLeaseNotice (15058530)", () => {
  // probe 결과로 확정된 실 필드명 기반.
  const sample = {
    PAN_ID: "2015122300019890",
    PAN_NM: "서울가좌 행복주택 예비입주자 모집공고(2026.05.07)",
    UPP_AIS_TP_CD: "06",
    UPP_AIS_TP_NM: "임대주택",
    AIS_TP_CD: "10",
    AIS_TP_CD_NM: "행복주택",
    CNP_CD_NM: "서울특별시",
    PAN_SS: "공고중",
    PAN_DT: "20260507",
    PAN_NT_ST_DT: "2026.05.07",
    CLSG_DT: "2099.12.31",
    DTL_URL: "https://apply.lh.or.kr/abc",
  };

  it("PAN_NM → title, AIS_TP_CD_NM → supplyType", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.title).toContain("행복주택");
    expect(a!.supplyType).toBe("행복주택");
    expect(a!.source).toBe("LH");
  });

  it("AIS_TP_CD_NM 부재 시 UPP_AIS_TP_NM 폴백", () => {
    const a = fromLhLeaseNotice({ ...sample, AIS_TP_CD_NM: undefined });
    expect(a!.supplyType).toBe("임대주택");
  });

  it("PAN_SS = '공고중' → status UPCOMING", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.status).toBe("UPCOMING");
  });

  it("PAN_SS = '접수마감' → status CLOSED", () => {
    const a = fromLhLeaseNotice({ ...sample, PAN_SS: "접수마감" });
    expect(a!.status).toBe("CLOSED");
  });

  it("PAN_DT (YYYYMMDD) → schedule.announcedAt 정규화", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.schedule.announcedAt).toBe("2026-05-07");
  });

  it("CLSG_DT (YYYY.MM.DD) → schedule.applyEndAt 정규화", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.schedule.applyEndAt).toBe("2099-12-31");
  });

  it("PAN_DT 부재 시 PAN_NT_ST_DT 폴백", () => {
    const a = fromLhLeaseNotice({ ...sample, PAN_DT: undefined });
    expect(a!.schedule.announcedAt).toBe("2026-05-07");
  });

  it("CNP_CD_NM → region.province", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.region.province).toBe("서울특별시");
  });

  it("PAN_ID → id 일부", () => {
    const a = fromLhLeaseNotice(sample);
    expect(a!.id).toBe("LH-LEASE-2015122300019890");
  });

  it("PAN_NM 누락 시 null", () => {
    expect(fromLhLeaseNotice({ ...sample, PAN_NM: "" })).toBeNull();
  });
});

describe("fromLhCenterNotice (15058222)", () => {
  const sample = {
    BBS_ID: "N2026123",
    BBS_TL: "행복주택 입주자 모집공고",
    AIS_TP_CD: "10",
    AIS_TP_CD_NM: "행복주택",
    REG_DT: "2026-05-01",
    DTL_URL: "https://apply.lh.or.kr/notice/123",
  };

  it("BBS_TL → title", () => {
    const a = fromLhCenterNotice(sample);
    expect(a!.title).toBe("행복주택 입주자 모집공고");
  });

  it("AIS_TP_CD_NM → supplyType", () => {
    const a = fromLhCenterNotice(sample);
    expect(a!.supplyType).toBe("행복주택");
  });

  it("BBS_TL 누락 시 null", () => {
    expect(fromLhCenterNotice({ ...sample, BBS_TL: undefined })).toBeNull();
  });
});
