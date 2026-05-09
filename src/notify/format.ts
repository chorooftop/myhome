import type { Announcement } from "../types/announcement";
import type {
  KakaoListItem,
  KakaoListTemplate,
} from "./kakao";

/** 청약홈 fallback URL — 공고 url 누락 시 / list header_link 기본값. */
const FALLBACK_URL = "https://www.applyhome.co.kr";

/** Kakao list 템플릿 한 청크의 contents 한도. */
const LIST_MAX = 5;
const LIST_MIN = 2;

/** "YYYY-MM-DD" 로컬 오늘 (KST 가정 — runtime 의 Date 가 KST 라고 신뢰). */
function todayLabel(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** D-Day 라벨. 날짜 없으면 null. */
export function ddayLabel(dateStr?: string, now: Date = new Date()): string | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / 86_400_000,
  );
  if (diffDays < 0) return `D+${-diffDays}(마감)`;
  if (diffDays === 0) return "D-Day";
  return `D-${diffDays}`;
}

export interface FormatOpts {
  /** title 에 포함되면 ⭐ prefix — 사용자 관심 키워드 강조 (config.filters.include_keywords). */
  highlightKeywords?: string[];
  now?: Date;
}

function isHighlight(title: string, keywords?: string[]): boolean {
  if (!keywords || keywords.length === 0) return false;
  return keywords.some((kw) => kw.length > 0 && title.includes(kw));
}

/**
 * eligibilityTags 중 사용자에게 가장 유의미한 것 우선 — description 에 1~N 개 노출.
 * - 분양가상한제: 가격 신호 (저렴할 가능성)
 * - 조정대상지역·투기과열지구: 자격 요건 강화 신호
 * - 공공주택지구·공공주택특별법: 공공 청약 자격 신호
 */
const TAG_PRIORITY = [
  "분양가상한제",
  "조정대상지역",
  "투기과열지구",
  "공공주택지구",
  "공공주택특별법",
  "대규모택지",
  "정비사업",
];

export function pickPriorityTags(tags: string[], limit: number = 2): string[] {
  if (tags.length === 0) return [];
  const priorityIdx = new Map(TAG_PRIORITY.map((t, i) => [t, i]));
  const sorted = [...tags].sort((a, b) => {
    const ia = priorityIdx.get(a) ?? Number.POSITIVE_INFINITY;
    const ib = priorityIdx.get(b) ?? Number.POSITIVE_INFINITY;
    return ia - ib;
  });
  return sorted.slice(0, limit);
}

/** 단일 공고 한 줄(들) 포맷. */
export function formatAnnouncement(
  a: Announcement,
  opts: FormatOpts = {},
): string {
  const region = [a.region.province, a.region.district]
    .filter(Boolean)
    .join(" ")
    .trim();
  const dday = ddayLabel(a.schedule.applyEndAt, opts.now);
  const tags = pickPriorityTags(a.eligibilityTags);
  const tagSegment = tags.length > 0 ? tags.join("·") : undefined;
  const meta = [a.supplyType, region, dday, tagSegment]
    .filter(Boolean)
    .join(" · ");
  const star = isHighlight(a.title, opts.highlightKeywords) ? "⭐ " : "";
  const lines = [`▸ ${star}${a.title}`, `   ${meta}`];
  if (a.url) lines.push(`   ${a.url}`);
  return lines.join("\n");
}

export interface DailyMessageOpts extends FormatOpts {
  totalNew: number;
  totalMatched: number;
}

/**
 * 일일 알림 메시지 — OPEN / UPCOMING 섹션 분리.
 * 카카오 text 200자 한도는 sendKakaoMessage 의 chunkText 가 라인 단위로 자동 분할.
 */
/**
 * N 개 항목을 list 템플릿 청크로 분배할 사이즈 배열.
 * - max 5, min 2 (카카오 list 한도).
 * - 마지막 청크가 1개가 되지 않게 균형: 예) 6→[4,2], 11→[5,4,2], 21→[5,5,5,4,2].
 * - n=1 이면 [1] 반환 (호출자가 text 폴백 책임).
 */
export function splitChunkSizes(
  n: number,
  max: number = LIST_MAX,
  min: number = LIST_MIN,
): number[] {
  if (n <= 0) return [];
  if (n < min) return [n];
  const out: number[] = [];
  let rem = n;
  while (rem > 0) {
    if (rem <= max) {
      out.push(rem);
      break;
    }
    const take = rem - max >= min ? max : rem - min;
    out.push(take);
    rem -= take;
  }
  return out;
}

/** 단일 공고를 KakaoListItem 으로 변환. */
export function formatAnnouncementListItem(
  a: Announcement,
  opts: FormatOpts = {},
): KakaoListItem {
  const region = [a.region.province, a.region.district]
    .filter(Boolean)
    .join(" ")
    .trim();
  const dday = ddayLabel(a.schedule.applyEndAt, opts.now);
  const star = isHighlight(a.title, opts.highlightKeywords) ? "⭐ " : "";
  const tags = pickPriorityTags(a.eligibilityTags);
  const tagSegment = tags.length > 0 ? tags.join("·") : undefined;
  const description = [a.supplyType, region, dday, tagSegment]
    .filter(Boolean)
    .join(" · ");
  const url = a.url || FALLBACK_URL;
  return {
    title: `${star}${a.title}`.slice(0, 200),
    description: description.slice(0, 200),
    link: { web_url: url, mobile_web_url: url },
  };
}

/**
 * 일일 알림을 카카오 list 템플릿 청크로 변환.
 * - 호출자는 announcements.length >= 2 인지 확인 후 사용.
 * - 청크별 header_title 에 "(i/n)" 표기 + 신규/매칭 카운트.
 */
export function formatDailyListChunks(
  announcements: Announcement[],
  opts: DailyMessageOpts,
): KakaoListTemplate[] {
  if (announcements.length < LIST_MIN) {
    throw new Error(
      `formatDailyListChunks 는 ${LIST_MIN}건 이상 필요 (현재 ${announcements.length}건). 호출자가 text 폴백을 사용해야 함.`,
    );
  }
  const date = todayLabel(opts.now);
  const items = announcements.map((a) => formatAnnouncementListItem(a, opts));
  const sizes = splitChunkSizes(items.length);
  const total = sizes.length;
  const headerLink: KakaoListItem["link"] = {
    web_url: FALLBACK_URL,
    mobile_web_url: FALLBACK_URL,
  };

  const chunks: KakaoListTemplate[] = [];
  let cursor = 0;
  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    const slice = items.slice(cursor, cursor + size);
    cursor += size;
    const counter = total > 1 ? ` (${i + 1}/${total})` : "";
    const header_title =
      i === 0
        ? `🏠 MyHouse ${date}${counter} — 신규 ${opts.totalNew}/매칭 ${opts.totalMatched}`
        : `🏠 MyHouse ${date}${counter}`;
    chunks.push({
      header_title: header_title.slice(0, 200),
      header_link: headerLink,
      contents: slice,
    });
  }
  return chunks;
}

export function formatDailyMessage(
  announcements: Announcement[],
  opts: DailyMessageOpts,
): string {
  const date = todayLabel(opts.now);
  if (announcements.length === 0) {
    return `🏠 [MyHouse ${date}]\n신규 매칭 공고 없음 (전체 매칭 ${opts.totalMatched}건).`;
  }
  const open = announcements.filter((a) => a.status === "OPEN");
  const upcoming = announcements.filter((a) => a.status === "UPCOMING");

  const lines: string[] = [
    `🏠 [MyHouse ${date}] 신규 ${opts.totalNew}건 / 매칭 ${opts.totalMatched}건`,
    "",
  ];
  if (open.length > 0) {
    lines.push(`▣ 접수중 (${open.length})`);
    lines.push(...open.map((a) => formatAnnouncement(a, opts)));
    lines.push("");
  }
  if (upcoming.length > 0) {
    lines.push(`▣ 공고중 (${upcoming.length})`);
    lines.push(...upcoming.map((a) => formatAnnouncement(a, opts)));
  }
  return lines.join("\n").trimEnd();
}
