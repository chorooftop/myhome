import type { AppConfig } from "../config/schema";

/** 청년 자격 한국 표준 — 만 19세 이상 39세 이하 (M5 §3). */
export const YOUTH_AGE_MIN = 19;
export const YOUTH_AGE_MAX = 39;

/**
 * "YYYY-MM-DD" 생년월일 → 만 나이 (한국 표준).
 * - 생일 지났으면 (현재 연도 - 출생연도)
 * - 안 지났으면 (현재 연도 - 출생연도 - 1)
 * - 잘못된 입력은 NaN 반환 (호출자 가드 책임).
 */
export function ageFromBirthDate(
  birthDate: string,
  now: Date = new Date(),
): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!m) return Number.NaN;
  const by = Number(m[1]);
  const bm = Number(m[2]);
  const bd = Number(m[3]);
  if (!Number.isFinite(by) || !Number.isFinite(bm) || !Number.isFinite(bd)) {
    return Number.NaN;
  }
  const ny = now.getFullYear();
  const nm = now.getMonth() + 1;
  const nd = now.getDate();
  let age = ny - by;
  if (nm < bm || (nm === bm && nd < bd)) age -= 1;
  return age;
}

/**
 * 거주 시작일 → 현재 거주 햇수 (소수점 버림).
 * 잘못된 입력은 NaN.
 */
export function residenceYears(
  movedInAt: string,
  now: Date = new Date(),
): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(movedInAt);
  if (!m) return Number.NaN;
  const start = new Date(`${movedInAt}T00:00:00`);
  if (Number.isNaN(start.getTime())) return Number.NaN;
  const diffMs = now.getTime() - start.getTime();
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000));
}

export interface UserProfile {
  age: number;
  isYouth: boolean; // 만 19~39
  hasNoHouse: boolean;
  residenceYears: number;
  province: string;
  district: string;
}

/**
 * config.user 로부터 자격 매칭에 쓸 사용자 프로필 도출.
 * - age / isYouth 는 만나이 기반.
 * - residenceYears 는 moved_in_at 기준 (거주 2년·5년 가산점 룰에 활용 가능).
 */
export function buildUserProfile(
  config: AppConfig,
  now: Date = new Date(),
): UserProfile {
  const age = ageFromBirthDate(config.user.birth_date, now);
  return {
    age,
    isYouth: age >= YOUTH_AGE_MIN && age <= YOUTH_AGE_MAX,
    hasNoHouse: !config.user.has_owned_house,
    residenceYears: residenceYears(config.user.current_residence.moved_in_at, now),
    province: config.user.current_residence.province,
    district: config.user.current_residence.district,
  };
}
