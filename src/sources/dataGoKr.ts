import type { Announcement } from "../types/announcement";
import {
  fromCheongyakAptDetail,
  fromCheongyakPblPvtRent,
  fromCheongyakRemndr,
  fromCheongyakUrbtyOfctl,
  fromLhCenterNotice,
  fromLhLeaseNotice,
} from "../normalize/toAnnouncement";
import { logger } from "../utils/log";

// ─────────────── Hosts ───────────────
const ODCLOUD_BASE = "https://api.odcloud.kr/api";
const LH_BASE = "http://apis.data.go.kr/B552555";

// ─────────────── 공통 helpers ───────────────

/** YYYY-MM-DD (청약홈 / 15058222 포맷) — UTC 기준 */
export function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** YYYYMMDD (15058530 포맷) */
export function formatCompactDate(d: Date): string {
  return formatIsoDate(d).replace(/-/g, "");
}

function readServiceKey(): string {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) {
    throw new Error(
      "DATA_GO_KR_KEY 가 설정되지 않았습니다. .env 에 채우세요.",
    );
  }
  return key;
}

interface OdcloudWrapper<T = unknown> {
  currentCount?: number;
  data?: T[];
  matchCount?: number;
  page?: number;
  perPage?: number;
  totalCount?: number;
}

interface LhWrapper<T = unknown> {
  response?: { body?: { items?: T[] | { item?: T[] | T } } };
}

/**
 * 응답 wrapper 안전 추출 — odcloud / LH (분양임대) / LH (REST 표준) / 평면 모두 대응.
 *
 * LH 분양임대공고문(15058530)·청약센터공지(15058222) 는
 *   [{dsSch:[]}, {dsList:[...], resHeader:[]}]
 * 형태로 응답한다 (probe 결과 확정).
 */
export function extractItems(json: unknown): unknown[] {
  if (Array.isArray(json)) {
    for (const el of json) {
      if (el && typeof el === "object" && "dsList" in el) {
        const dsList = (el as { dsList?: unknown }).dsList;
        if (Array.isArray(dsList)) return dsList;
      }
    }
    return json;
  }
  const obj = (json ?? {}) as OdcloudWrapper & LhWrapper;
  if (Array.isArray(obj.data)) return obj.data;
  const lhItems = obj.response?.body?.items;
  if (Array.isArray(lhItems)) return lhItems;
  if (lhItems && typeof lhItems === "object" && "item" in lhItems) {
    const inner = (lhItems as { item?: unknown }).item;
    if (Array.isArray(inner)) return inner;
    if (inner) return [inner];
  }
  return [];
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": "myhouse-bot/0.1" },
  });
  if (!res.ok) {
    throw new Error(`OpenAPI 호출 실패 ${res.status} ${res.statusText} — ${url}`);
  }
  return res.json();
}

// ─────────────── 청약홈 (15098547) — operation 1 / APT 상세 ───────────────

export interface AptDetailOpts {
  since: Date;
  /** HSSPLY_ADRES LIKE 검색 — 예: "서울", "경기" */
  addressLike?: string;
  /** HOUSE_SECD: 01=APT 09=민간사전청약 10=신혼희망타운 */
  houseSecd?: string;
  page?: number;
  perPage?: number;
}

export function buildAptDetailUrl(opts: AptDetailOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("page", String(opts.page ?? 1));
  params.set("perPage", String(opts.perPage ?? 200));
  params.set("returnType", "JSON");
  params.set("cond[RCRIT_PBLANC_DE::GTE]", formatIsoDate(opts.since));
  if (opts.addressLike) {
    params.set("cond[HSSPLY_ADRES::LIKE]", opts.addressLike);
  }
  if (opts.houseSecd) {
    params.set("cond[HOUSE_SECD::EQ]", opts.houseSecd);
  }
  return `${ODCLOUD_BASE}/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail?${params.toString()}`;
}

export async function fetchAptDetail(
  opts: AptDetailOpts,
): Promise<Announcement[]> {
  const url = buildAptDetailUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  logger.debug({ op: "fetchAptDetail", count: items.length }, "fetched");
  return items
    .map((raw) => fromCheongyakAptDetail(raw))
    .filter((a): a is Announcement => a !== null);
}

// ─────────────── 청약홈 (15098547) — operation 2 / 오피스텔·도시형 ───────────────

export interface BaseCheongyakOpts {
  since: Date;
  addressLike?: string;
  page?: number;
  perPage?: number;
}

export function buildUrbtyOfctlUrl(opts: BaseCheongyakOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("page", String(opts.page ?? 1));
  params.set("perPage", String(opts.perPage ?? 200));
  params.set("returnType", "JSON");
  params.set("cond[RCRIT_PBLANC_DE::GTE]", formatIsoDate(opts.since));
  if (opts.addressLike) {
    params.set("cond[HSSPLY_ADRES::LIKE]", opts.addressLike);
  }
  return `${ODCLOUD_BASE}/ApplyhomeInfoDetailSvc/v1/getUrbtyOfctlLttotPblancDetail?${params.toString()}`;
}

export async function fetchUrbtyOfctl(
  opts: BaseCheongyakOpts,
): Promise<Announcement[]> {
  const url = buildUrbtyOfctlUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  return items
    .map((raw) => fromCheongyakUrbtyOfctl(raw))
    .filter((a): a is Announcement => a !== null);
}

// ─────────────── 청약홈 (15098547) — operation 3 / 잔여세대 (무순위) ───────────────

export function buildRemndrUrl(opts: BaseCheongyakOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("page", String(opts.page ?? 1));
  params.set("perPage", String(opts.perPage ?? 200));
  params.set("returnType", "JSON");
  params.set("cond[RCRIT_PBLANC_DE::GTE]", formatIsoDate(opts.since));
  if (opts.addressLike) {
    params.set("cond[HSSPLY_ADRES::LIKE]", opts.addressLike);
  }
  return `${ODCLOUD_BASE}/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail?${params.toString()}`;
}

export async function fetchRemndr(
  opts: BaseCheongyakOpts,
): Promise<Announcement[]> {
  const url = buildRemndrUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  return items
    .map((raw) => fromCheongyakRemndr(raw))
    .filter((a): a is Announcement => a !== null);
}

// ─────────────── 청약홈 (15098547) — operation 4 / 공공지원민간임대 ───────────────

export function buildPblPvtRentUrl(opts: BaseCheongyakOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("page", String(opts.page ?? 1));
  params.set("perPage", String(opts.perPage ?? 200));
  params.set("returnType", "JSON");
  // op4 RCRIT_PBLANC_DE 는 YYYYMMDD 포맷 (probe 확정) — op1/op3 의 YYYY-MM-DD 와 다름
  params.set("cond[RCRIT_PBLANC_DE::GTE]", formatCompactDate(opts.since));
  if (opts.addressLike) {
    params.set("cond[HSSPLY_ADRES::LIKE]", opts.addressLike);
  }
  return `${ODCLOUD_BASE}/ApplyhomeInfoDetailSvc/v1/getPblPvtRentLttotPblancDetail?${params.toString()}`;
}

export async function fetchPblPvtRent(
  opts: BaseCheongyakOpts,
): Promise<Announcement[]> {
  const url = buildPblPvtRentUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  return items
    .map((raw) => fromCheongyakPblPvtRent(raw))
    .filter((a): a is Announcement => a !== null);
}

// ─────────────── LH 분양임대공고문 (15058530) ───────────────

export interface LhLeaseNoticeOpts {
  since: Date;
  until?: Date;
  /** CNP_CD: 11=서울 41=경기 28=인천 ... */
  cnpCd?: string;
  /** UPP_AIS_TP_CD: 05=분양주택 06=임대주택 39=신혼희망타운 ... */
  uppAisTpCd?: string;
  /** PAN_SS: 공고중 / 접수중 / 접수마감 / 상담요청 / 정정공고중 */
  panSs?: string;
  page?: number;
  pageSize?: number;
}

export function buildLhLeaseNoticeUrl(opts: LhLeaseNoticeOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("PG_SZ", String(opts.pageSize ?? 50));
  params.set("PAGE", String(opts.page ?? 1));
  params.set("PAN_ST_DT", formatCompactDate(opts.since));
  params.set("PAN_ED_DT", formatCompactDate(opts.until ?? new Date()));
  if (opts.uppAisTpCd) params.set("UPP_AIS_TP_CD", opts.uppAisTpCd);
  if (opts.cnpCd) params.set("CNP_CD", opts.cnpCd);
  if (opts.panSs) params.set("PAN_SS", opts.panSs);
  return `${LH_BASE}/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1?${params.toString()}`;
}

export async function fetchLhLeaseNotice(
  opts: LhLeaseNoticeOpts,
): Promise<Announcement[]> {
  const url = buildLhLeaseNoticeUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  return items
    .map((raw) => fromLhLeaseNotice(raw))
    .filter((a): a is Announcement => a !== null);
}

// ─────────────── LH 청약센터 공지사항 (15058222) ───────────────

export interface LhCenterNoticeOpts {
  since: Date;
  until?: Date;
  uppAisTpCd?: string;
  /** AIS_TP_CD ~ AIS_TP_CD_INT3 까지 최대 4개 */
  aisTpCds?: string[];
  page?: number;
  pageSize?: number;
}

export function buildLhCenterNoticeUrl(opts: LhCenterNoticeOpts): string {
  const params = new URLSearchParams();
  params.set("serviceKey", readServiceKey());
  params.set("PG_SZ", String(opts.pageSize ?? 50));
  params.set("PAGE", String(opts.page ?? 1));
  // 15058222 는 YYYY-MM-DD 포맷 (15058530 과 다름!)
  params.set("SCH_ST_DT", formatIsoDate(opts.since));
  params.set("SCH_ED_DT", formatIsoDate(opts.until ?? new Date()));
  if (opts.uppAisTpCd) params.set("UPP_AIS_TP_CD", opts.uppAisTpCd);
  const codes = opts.aisTpCds ?? [];
  const slots = ["AIS_TP_CD", "AIS_TP_CD_INT", "AIS_TP_CD_INT2", "AIS_TP_CD_INT3"];
  codes.slice(0, 4).forEach((c, i) => {
    if (c) params.set(slots[i], c);
  });
  return `${LH_BASE}/lhNoticeInfo1/getNoticeInfo1?${params.toString()}`;
}

export async function fetchLhCenterNotice(
  opts: LhCenterNoticeOpts,
): Promise<Announcement[]> {
  const url = buildLhCenterNoticeUrl(opts);
  const json = await fetchJson(url);
  const items = extractItems(json);
  return items
    .map((raw) => fromLhCenterNotice(raw))
    .filter((a): a is Announcement => a !== null);
}
