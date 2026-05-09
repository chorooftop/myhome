import type { Announcement } from "../types/announcement";
import type { AppConfig } from "../config/schema";
import { matchesArea } from "../filters/area";
import { matchesRegion } from "../filters/region";

/**
 * config.supply_types 의 사용자 정의 키 → 응답에 등장할 수 있는 한국어 키워드.
 * supplyType / title / eligibilityTags 어디든 한 키워드라도 포함되면 매칭.
 *
 * 매핑 근거:
 * - 청약홈 op1 supplyType: "APT / 민영", "APT / 국민", "신혼희망타운 / 국민" 등
 * - 청약홈 op3: "불법행위 재공급", "무순위" 등
 * - 청약홈 op4: "공공지원민간임대 / 공공지원민간임대"
 * - LH 15058530: "행복주택", "국민임대", "공공임대", "영구임대", "통합공공임대", "분양주택" 등
 */
const SUPPLY_TYPE_KEYWORDS: Record<string, string[]> = {
  공공분양: ["공공분양", "분양주택", "국민"],
  공공임대_국민: ["국민임대"],
  공공임대_영구: ["영구임대"],
  공공임대_행복주택: ["행복주택"],
  공공임대_통합: ["통합공공임대"],
  공공임대_장기전세: ["장기전세"],
  매입임대_청년: ["매입임대"],
  매입임대_신혼: ["매입임대", "신혼"],
  전세임대_청년: ["전세임대"],
  전세임대_신혼: ["전세임대", "신혼"],
  신혼희망타운: ["신혼희망타운"],
  공공지원민간임대: ["공공지원민간임대"],
};

/**
 * supply_types 화이트리스트 매칭 (느슨함 — 키워드 OR 매칭).
 * 빈 배열이면 통과.
 */
export function matchesSupplyType(
  a: Announcement,
  config: AppConfig,
): boolean {
  if (config.supply_types.length === 0) return true;
  const haystack = [a.supplyType, a.title, ...a.eligibilityTags]
    .filter(Boolean)
    .join(" ");
  for (const wanted of config.supply_types) {
    const kws = SUPPLY_TYPE_KEYWORDS[wanted] ?? [wanted];
    if (kws.some((kw) => haystack.includes(kw))) return true;
  }
  return false;
}

/**
 * include/exclude 키워드 둘 다 title 기반.
 * - exclude: 하나라도 포함되면 fail
 * - include: 비어있지 않은데 하나도 매칭 안 되면 fail (옵션이라 일단 가산점 용도, 강제 X)
 */
export function passesKeywordFilter(
  a: Announcement,
  config: AppConfig,
): boolean {
  const ex = config.filters.exclude_keywords;
  if (ex.some((kw) => a.title.includes(kw))) return false;
  return true;
}

export interface ApplyFiltersOpts {
  excludeClosed?: boolean;
}

/**
 * 전체 필터 파이프 — region → supply_types → area → keyword → status.
 */
export function applyFilters(
  items: Announcement[],
  config: AppConfig,
  opts: ApplyFiltersOpts = {},
): Announcement[] {
  const excludeClosed = opts.excludeClosed ?? true;
  return items.filter((a) => {
    if (excludeClosed && a.status === "CLOSED") return false;
    if (!matchesRegion(a, config)) return false;
    if (!matchesSupplyType(a, config)) return false;
    if (!matchesArea(a, config)) return false;
    if (!passesKeywordFilter(a, config)) return false;
    return true;
  });
}
