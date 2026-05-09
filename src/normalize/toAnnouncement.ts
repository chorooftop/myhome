import type {
  Announcement,
  AnnouncementRegion,
  AnnouncementSchedule,
  AnnouncementStatus,
} from "../types/announcement";

// ─────────────── 공통 helpers ───────────────

function asString(v: unknown): string | undefined {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s.length === 0 ? undefined : s;
}

function asInt(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(String(v).replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

/**
 * 다양한 OpenAPI 응답의 날짜 표기를 ISO("YYYY-MM-DD") 로 정규화.
 *  - 청약홈 op1/op3: "YYYY-MM-DD"
 *  - 청약홈 op4: "YYYYMMDD"
 *  - LH 15058530 PAN_DT: "YYYYMMDD"
 *  - LH 15058530 PAN_NT_ST_DT / CLSG_DT: "YYYY.MM.DD"
 *  - 헤더 RS_DTTM: "YYYYMMDDHHmmss"
 */
function normalizeDate(v: unknown): string | undefined {
  const s = asString(v);
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s.replace(/\./g, "-");
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (/^\d{14}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const head = s.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(head)) return head;
  return undefined;
}

/**
 * 한국 행정주소 문자열을 province / district / dong 으로 분해.
 * 예: "서울특별시 강동구 천호동 168" → { province: "서울특별시", district: "강동구", dong: "천호동" }
 */
function parseKoreanAddress(addr?: string): {
  province: string;
  district: string;
  dong?: string;
} {
  if (!addr) return { province: "", district: "" };
  const tokens = addr.trim().split(/\s+/);
  return {
    province: tokens[0] ?? "",
    district: tokens[1] ?? "",
    dong: tokens[2],
  };
}

function makeRegion(fullAddress?: string, provinceFallback?: string): AnnouncementRegion {
  const parsed = parseKoreanAddress(fullAddress);
  return {
    province: parsed.province || provinceFallback || "",
    district: parsed.district,
    dong: parsed.dong,
    fullAddress: fullAddress ?? provinceFallback ?? "",
  };
}

function deriveStatus(
  schedule: AnnouncementSchedule,
  now: Date = new Date(),
): AnnouncementStatus {
  const start = schedule.applyStartAt ? new Date(schedule.applyStartAt) : undefined;
  const end = schedule.applyEndAt ? new Date(schedule.applyEndAt) : undefined;
  if (end && end.getTime() < now.getTime()) return "CLOSED";
  if (start && start.getTime() > now.getTime()) return "UPCOMING";
  return "OPEN";
}

function statusFromPanSs(panSs?: string): AnnouncementStatus | undefined {
  if (!panSs) return undefined;
  if (panSs.includes("마감")) return "CLOSED";
  if (panSs.includes("접수")) return "OPEN";
  if (panSs.includes("공고")) return "UPCOMING";
  return undefined;
}

function makeId(source: string, ...parts: Array<string | undefined>): string {
  const tail = parts.filter(Boolean).join("-");
  return tail.length > 0 ? `${source}-${tail}` : `${source}-unknown`;
}

// ─────────────── 청약홈 — operation 1: APT 상세 (15098547) ───────────────

interface CheongyakAptRaw {
  HOUSE_MANAGE_NO?: unknown;
  PBLANC_NO?: unknown;
  HOUSE_NM?: unknown;
  HOUSE_SECD_NM?: unknown;
  HOUSE_DTL_SECD_NM?: unknown;
  SUBSCRPT_AREA_CODE_NM?: unknown;
  HSSPLY_ADRES?: unknown;
  TOT_SUPLY_HSHLDCO?: unknown;
  RCRIT_PBLANC_DE?: unknown;
  RCEPT_BGNDE?: unknown;
  RCEPT_ENDDE?: unknown;
  SPSPLY_RCEPT_BGNDE?: unknown;
  SPSPLY_RCEPT_ENDDE?: unknown;
  GNRL_RNK1_CRSPAREA_RCPTDE?: unknown;
  GNRL_RNK1_CRSPAREA_ENDDE?: unknown;
  PBLANC_URL?: unknown;
  // 자격·규제 플래그 (Y/N) — M5 §3 자동 태깅
  IMPRMN_BSNS_AT?: unknown;
  LRSCL_BLDLND_AT?: unknown;
  MDAT_TRGET_AREA_SECD?: unknown;
  NPLN_PRVOPR_PUBLIC_HOUSE_AT?: unknown;
  PARCPRC_ULS_AT?: unknown;
  PUBLIC_HOUSE_EARTH_AT?: unknown;
  PUBLIC_HOUSE_SPCLW_APPLC_AT?: unknown;
  SPECLT_RDN_EARTH_AT?: unknown;
}

/**
 * 청약홈 op1 의 8개 자격·규제 플래그 (모두 Y/N) → 한국어 라벨로 변환.
 * Y 인 것만 반환. eligibilityTags 에 추가되어 정보 표시 + supply_types 키워드 매칭에 활용.
 */
const APT_FLAG_LABELS: Array<[keyof CheongyakAptRaw, string]> = [
  ["PARCPRC_ULS_AT", "분양가상한제"],
  ["MDAT_TRGET_AREA_SECD", "조정대상지역"],
  ["SPECLT_RDN_EARTH_AT", "투기과열지구"],
  ["LRSCL_BLDLND_AT", "대규모택지"],
  ["PUBLIC_HOUSE_EARTH_AT", "공공주택지구"],
  ["PUBLIC_HOUSE_SPCLW_APPLC_AT", "공공주택특별법"],
  ["IMPRMN_BSNS_AT", "정비사업"],
  ["NPLN_PRVOPR_PUBLIC_HOUSE_AT", "비계획민영공공주택"],
];

export function extractAptFlagTags(r: CheongyakAptRaw): string[] {
  const tags: string[] = [];
  for (const [field, label] of APT_FLAG_LABELS) {
    if (asString(r[field]) === "Y") tags.push(label);
  }
  return tags;
}

export function fromCheongyakAptDetail(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as CheongyakAptRaw;
  const houseNm = asString(r.HOUSE_NM);
  if (!houseNm) return null;

  const schedule: AnnouncementSchedule = {
    announcedAt: normalizeDate(r.RCRIT_PBLANC_DE),
    applyStartAt:
      normalizeDate(r.RCEPT_BGNDE) ??
      normalizeDate(r.GNRL_RNK1_CRSPAREA_RCPTDE) ??
      normalizeDate(r.SPSPLY_RCEPT_BGNDE),
    applyEndAt:
      normalizeDate(r.RCEPT_ENDDE) ??
      normalizeDate(r.GNRL_RNK1_CRSPAREA_ENDDE) ??
      normalizeDate(r.SPSPLY_RCEPT_ENDDE),
  };

  const supplyType = [asString(r.HOUSE_SECD_NM), asString(r.HOUSE_DTL_SECD_NM)]
    .filter(Boolean)
    .join(" / ");

  return {
    id: makeId("CHEONGYAK-APT", asString(r.HOUSE_MANAGE_NO), asString(r.PBLANC_NO)),
    source: "CHEONGYAK",
    title: houseNm,
    supplyType: supplyType || "APT",
    eligibilityTags: extractAptFlagTags(r),
    region: makeRegion(asString(r.HSSPLY_ADRES), asString(r.SUBSCRPT_AREA_CODE_NM)),
    units: asInt(r.TOT_SUPLY_HSHLDCO) ?? 0,
    schedule,
    status: deriveStatus(schedule),
    url: asString(r.PBLANC_URL) ?? "",
    raw,
  };
}

// ─────────────── 청약홈 — operation 2: 오피스텔·도시형 ───────────────

export function fromCheongyakUrbtyOfctl(raw: unknown): Announcement | null {
  // op2 응답 구조는 op1 과 거의 동일하다고 가정 (probe 후 분기 추가).
  const a = fromCheongyakAptDetail(raw);
  if (!a) return null;
  return {
    ...a,
    id: a.id.replace(/^CHEONGYAK-APT/, "CHEONGYAK-URBTY"),
    supplyType: a.supplyType || "오피스텔/도시형",
  };
}

// ─────────────── 청약홈 — operation 3: 잔여세대 (무순위) ───────────────
// op3 는 op1 과 필드명이 다름: 일반 접수일이 GNRL_RCEPT_BGNDE/ENDDE.

interface CheongyakRemndrRaw {
  HOUSE_MANAGE_NO?: unknown;
  PBLANC_NO?: unknown;
  HOUSE_NM?: unknown;
  HOUSE_SECD_NM?: unknown;
  SUBSCRPT_AREA_CODE_NM?: unknown;
  HSSPLY_ADRES?: unknown;
  TOT_SUPLY_HSHLDCO?: unknown;
  RCRIT_PBLANC_DE?: unknown;
  GNRL_RCEPT_BGNDE?: unknown;
  GNRL_RCEPT_ENDDE?: unknown;
  SUBSCRPT_RCEPT_BGNDE?: unknown;
  SUBSCRPT_RCEPT_ENDDE?: unknown;
  PBLANC_URL?: unknown;
}

export function fromCheongyakRemndr(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as CheongyakRemndrRaw;
  const houseNm = asString(r.HOUSE_NM);
  if (!houseNm) return null;

  const schedule: AnnouncementSchedule = {
    announcedAt: normalizeDate(r.RCRIT_PBLANC_DE),
    applyStartAt:
      normalizeDate(r.GNRL_RCEPT_BGNDE) ?? normalizeDate(r.SUBSCRPT_RCEPT_BGNDE),
    applyEndAt:
      normalizeDate(r.GNRL_RCEPT_ENDDE) ?? normalizeDate(r.SUBSCRPT_RCEPT_ENDDE),
  };

  return {
    id: makeId(
      "CHEONGYAK-REMNDR",
      asString(r.HOUSE_MANAGE_NO),
      asString(r.PBLANC_NO),
    ),
    source: "CHEONGYAK",
    title: houseNm,
    supplyType: asString(r.HOUSE_SECD_NM) ?? "잔여세대(무순위)",
    eligibilityTags: ["무순위"],
    region: makeRegion(asString(r.HSSPLY_ADRES), asString(r.SUBSCRPT_AREA_CODE_NM)),
    units: asInt(r.TOT_SUPLY_HSHLDCO) ?? 0,
    schedule,
    status: deriveStatus(schedule),
    url: asString(r.PBLANC_URL) ?? "",
    raw,
  };
}

// ─────────────── 청약홈 — operation 4: 공공지원민간임대 ───────────────
// op4 는 op1 과 필드명이 다름: HOUSE_DETAIL_SECD (op1: HOUSE_DTL_SECD), 일반 접수일이 SUBSCRPT_RCEPT_*.

interface CheongyakPblPvtRentRaw {
  HOUSE_MANAGE_NO?: unknown;
  PBLANC_NO?: unknown;
  HOUSE_NM?: unknown;
  HOUSE_SECD_NM?: unknown;
  HOUSE_DETAIL_SECD_NM?: unknown;
  SUBSCRPT_AREA_CODE_NM?: unknown;
  HSSPLY_ADRES?: unknown;
  TOT_SUPLY_HSHLDCO?: unknown;
  RCRIT_PBLANC_DE?: unknown;
  SUBSCRPT_RCEPT_BGNDE?: unknown;
  SUBSCRPT_RCEPT_ENDDE?: unknown;
  PBLANC_URL?: unknown;
}

export function fromCheongyakPblPvtRent(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as CheongyakPblPvtRentRaw;
  const houseNm = asString(r.HOUSE_NM);
  if (!houseNm) return null;

  const schedule: AnnouncementSchedule = {
    announcedAt: normalizeDate(r.RCRIT_PBLANC_DE),
    applyStartAt: normalizeDate(r.SUBSCRPT_RCEPT_BGNDE),
    applyEndAt: normalizeDate(r.SUBSCRPT_RCEPT_ENDDE),
  };

  const supplyType = [
    asString(r.HOUSE_SECD_NM),
    asString(r.HOUSE_DETAIL_SECD_NM),
  ]
    .filter(Boolean)
    .join(" / ");

  return {
    id: makeId(
      "CHEONGYAK-PBLPVT",
      asString(r.HOUSE_MANAGE_NO),
      asString(r.PBLANC_NO),
    ),
    source: "CHEONGYAK",
    title: houseNm,
    supplyType: supplyType || "공공지원민간임대",
    eligibilityTags: ["공공지원민간임대"],
    region: makeRegion(asString(r.HSSPLY_ADRES), asString(r.SUBSCRPT_AREA_CODE_NM)),
    units: asInt(r.TOT_SUPLY_HSHLDCO) ?? 0,
    schedule,
    status: deriveStatus(schedule),
    url: asString(r.PBLANC_URL) ?? "",
    raw,
  };
}

// ─────────────── LH 분양임대공고문 (15058530) ───────────────
// probe 결과 확정된 필드 기반.
// - PAN_DT: 게시일 (YYYYMMDD)
// - PAN_NT_ST_DT: 게시 시작일 (YYYY.MM.DD)
// - CLSG_DT: 공고 마감일 (YYYY.MM.DD) — 실제 청약 접수 마감과 같지 않을 수 있음 (PDF 안에 상세).
// - PAN_SS: 공고중 / 접수마감 / 정정공고중 등
// - 응답엔 풀주소/세대수가 없으므로 region.fullAddress 는 PAN_NM 에서 추출 시도.

interface LhLeaseRaw {
  PAN_ID?: unknown;
  PAN_NM?: unknown; // 공고명 (예: "서울가좌 행복주택 예비입주자 모집공고(2026.05.07)")
  UPP_AIS_TP_CD?: unknown;
  UPP_AIS_TP_NM?: unknown; // (CD_NM 아닌 그냥 NM)
  AIS_TP_CD?: unknown;
  AIS_TP_CD_NM?: unknown;
  CNP_CD_NM?: unknown; // 지역명 (예: "서울특별시")
  PAN_SS?: unknown; // 공고상태
  PAN_DT?: unknown; // 게시일 YYYYMMDD
  PAN_NT_ST_DT?: unknown; // 게시 시작일 YYYY.MM.DD
  CLSG_DT?: unknown; // 공고 마감일 YYYY.MM.DD
  DTL_URL?: unknown;
}

export function fromLhLeaseNotice(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as LhLeaseRaw;
  const title = asString(r.PAN_NM);
  if (!title) return null;

  const announcedAt =
    normalizeDate(r.PAN_DT) ?? normalizeDate(r.PAN_NT_ST_DT);
  const schedule: AnnouncementSchedule = {
    announcedAt,
    applyStartAt: announcedAt,
    applyEndAt: normalizeDate(r.CLSG_DT),
  };

  const status =
    statusFromPanSs(asString(r.PAN_SS)) ?? deriveStatus(schedule);

  return {
    id: makeId("LH-LEASE", asString(r.PAN_ID)),
    source: "LH",
    title,
    supplyType:
      asString(r.AIS_TP_CD_NM) ?? asString(r.UPP_AIS_TP_NM) ?? "LH",
    eligibilityTags: [],
    region: makeRegion(undefined, asString(r.CNP_CD_NM)),
    units: 0,
    schedule,
    status,
    url: asString(r.DTL_URL) ?? "",
    raw,
  };
}

// ─────────────── LH 청약센터 공지사항 (15058222) ───────────────
// TODO probe: 응답 필드명 확정 후 수정.

interface LhCenterRaw {
  BBS_ID?: unknown;
  BBS_NO?: unknown;
  BBS_TL?: unknown; // 제목
  BBS_DTL_CTS?: unknown;
  UPP_AIS_TP_CD?: unknown;
  UPP_AIS_TP_CD_NM?: unknown;
  AIS_TP_CD?: unknown;
  AIS_TP_CD_NM?: unknown;
  REG_DT?: unknown; // 등록일
  DTL_URL?: unknown;
}

export function fromLhCenterNotice(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as LhCenterRaw;
  const title = asString(r.BBS_TL);
  if (!title) return null;

  const schedule: AnnouncementSchedule = {
    announcedAt: normalizeDate(r.REG_DT),
  };

  return {
    id: makeId("LH-NOTICE", asString(r.BBS_ID) ?? asString(r.BBS_NO)),
    source: "LH",
    title,
    supplyType:
      asString(r.AIS_TP_CD_NM) ?? asString(r.UPP_AIS_TP_CD_NM) ?? "LH-공지",
    eligibilityTags: [],
    region: { province: "", district: "", fullAddress: "" },
    units: 0,
    schedule,
    status: deriveStatus(schedule),
    url: asString(r.DTL_URL) ?? "",
    raw,
  };
}
