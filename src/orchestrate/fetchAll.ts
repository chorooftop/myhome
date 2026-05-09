import type { Announcement } from "../types/announcement";
import {
  fetchAptDetail,
  fetchLhCenterNotice,
  fetchLhLeaseNotice,
  fetchPblPvtRent,
  fetchRemndr,
} from "../sources/dataGoKr";
import { logger } from "../utils/log";

const SLEEP_MS = 200;
const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

export interface FetchAllOpts {
  /** 모집공고일 GTE 기준 일수 (기본 60) */
  sinceDays?: number;
  /**
   * 청약홈 op4 (공공지원민간임대) 전용 since 일수 (기본 14).
   * 응답 대부분 CLOSED 라 별도로 좁혀야 노이즈가 줄어듦 — M5 §1.
   */
  op4SinceDays?: number;
  /** 청약홈/LH perPage·PG_SZ */
  perPage?: number;
}

export interface ResolvedSinceDays {
  default: number;
  op4: number;
}

export function resolveSinceDays(opts: FetchAllOpts = {}): ResolvedSinceDays {
  return {
    default: opts.sinceDays ?? 60,
    op4: opts.op4SinceDays ?? 14,
  };
}

interface PlannedCall {
  label: string;
  run: () => Promise<Announcement[]>;
}

/**
 * notes/openapi-mapping.md "일일 cron 호출 매트릭스" 8개를 직렬 실행.
 * - 30 TPS 한도 보호 위해 200ms sleep
 * - 한 호출 실패는 격리 (warn 로그 후 다음 호출 계속)
 * - op4 만 since 를 더 좁게 적용 (M5 §1)
 */
export async function fetchAllSources(
  opts: FetchAllOpts = {},
): Promise<Announcement[]> {
  const { default: defaultDays, op4: op4Days } = resolveSinceDays(opts);
  const perPage = opts.perPage ?? 200;
  const now = Date.now();
  const defaultSince = new Date(now - defaultDays * 24 * 60 * 60 * 1000);
  const op4Since = new Date(now - op4Days * 24 * 60 * 60 * 1000);

  const calls: PlannedCall[] = [
    {
      label: "청약홈 op1 APT 서울",
      run: () =>
        fetchAptDetail({ since: defaultSince, addressLike: "서울", perPage }),
    },
    {
      label: "청약홈 op1 APT 경기",
      run: () =>
        fetchAptDetail({ since: defaultSince, addressLike: "경기", perPage }),
    },
    {
      label: "청약홈 op4 공공지원민간임대",
      run: () => fetchPblPvtRent({ since: op4Since, perPage }),
    },
    {
      label: "청약홈 op3 잔여세대",
      run: () => fetchRemndr({ since: defaultSince, perPage }),
    },
    {
      label: "LH 분양임대 서울 임대",
      run: () =>
        fetchLhLeaseNotice({
          since: defaultSince,
          cnpCd: "11",
          uppAisTpCd: "06",
          pageSize: perPage,
        }),
    },
    {
      label: "LH 분양임대 경기 임대",
      run: () =>
        fetchLhLeaseNotice({
          since: defaultSince,
          cnpCd: "41",
          uppAisTpCd: "06",
          pageSize: perPage,
        }),
    },
    {
      label: "LH 분양임대 서울 분양",
      run: () =>
        fetchLhLeaseNotice({
          since: defaultSince,
          cnpCd: "11",
          uppAisTpCd: "05",
          pageSize: perPage,
        }),
    },
    {
      label: "LH 청약센터 매입·전세 임대",
      run: () =>
        fetchLhCenterNotice({
          since: defaultSince,
          aisTpCds: ["17", "26", "36"],
          pageSize: perPage,
        }),
    },
  ];

  const all: Announcement[] = [];
  for (const c of calls) {
    try {
      const items = await c.run();
      all.push(...items);
      logger.info({ label: c.label, count: items.length }, "fetched");
    } catch (err) {
      logger.warn(
        {
          label: c.label,
          err: err instanceof Error ? err.message : String(err),
        },
        "fetch 실패 — 건너뜀",
      );
    }
    await sleep(SLEEP_MS);
  }
  return all;
}

/** id 기준 dedupe — 첫 등장만 유지. */
export function dedupeById(items: Announcement[]): Announcement[] {
  const map = new Map<string, Announcement>();
  for (const a of items) {
    if (!map.has(a.id)) map.set(a.id, a);
  }
  return [...map.values()];
}

/** 정정공고/재공고 등 LH 패턴의 title 변형을 정규화 — dedupe 키 전용. */
function normalizeTitleForDedupe(t: string): string {
  return t
    .replace(/\[?(정정|재)공고\]?/g, "")
    .replace(/\([^)]*\d{2,4}[.\-/]\d{1,2}[.\-/]\d{1,2}[^)]*\)/g, "") // (2026.04.30), (26.04.30공고) 등 날짜 포함 괄호
    .replace(/[\s,()「」"'`·.\-/]+/g, "")
    .toLowerCase();
}

/**
 * 정정공고/원공고 짝을 한 건으로 합치는 2차 dedupe.
 * 키: source + province + 정규화 title. 더 최신(announcedAt) 또는 정정공고가 우선.
 */
export function dedupeBySimilarTitle(items: Announcement[]): Announcement[] {
  const map = new Map<string, Announcement>();
  for (const a of items) {
    const key = `${a.source}:${a.region.province}:${normalizeTitleForDedupe(a.title)}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, a);
      continue;
    }
    const da = a.schedule.announcedAt ?? "0";
    const dp = prev.schedule.announcedAt ?? "0";
    const aIsCorrection = a.title.includes("정정공고");
    const pIsCorrection = prev.title.includes("정정공고");
    if (da > dp) map.set(key, a);
    else if (da === dp && aIsCorrection && !pIsCorrection) map.set(key, a);
  }
  return [...map.values()];
}
