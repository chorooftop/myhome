import type { Announcement } from "../types/announcement";
import type { AppConfig } from "../config/schema";

/**
 * 사용자의 자격 유형 화이트리스트와 공고의 eligibilityTags 가 1개라도 겹치는지.
 * 공고가 자격 정보를 명시하지 않은 경우(빈 배열)는 일단 통과시켜 사용자 판단에 맡김.
 * TODO M3: 만 나이·소득·자산 등 세부 자격 추정 로직 추가.
 */
export function matchesEligibility(
  announcement: Announcement,
  config: AppConfig,
): boolean {
  if (announcement.eligibilityTags.length === 0) return true;
  const want = new Set(config.eligibility);
  return announcement.eligibilityTags.some((tag) => want.has(tag));
}
