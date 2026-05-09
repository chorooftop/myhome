import type { Announcement } from "../types/announcement";
import type { AppConfig } from "../config/schema";

const EARTH_RADIUS_KM = 6371;

export interface LatLng {
  lat: number;
  lng: number;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sa =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(sa)));
}

/**
 * preferred 리스트와 공고 region 의 매칭 인덱스. 못 찾으면 +Infinity.
 * - "서울특별시 강동구" / "서울특별시" 모두 지원.
 * - LH 응답처럼 region.district 가 비어있는 경우, title 에서 시·구 키워드 매칭 폴백.
 *   ("구리시" 의 root="구리" 가 title 에 포함되면 매칭 — "구리,남양주시" 같은 멀티시 PAN_NM 대응)
 */
export function regionPriority(
  announcement: Announcement,
  config: AppConfig,
): number {
  const r = announcement.region;
  const title = announcement.title;
  for (let i = 0; i < config.region.preferred.length; i++) {
    const p = config.region.preferred[i].trim();
    const pParts = p.split(/\s+/);
    if (pParts.length === 1) {
      if (r.province === pParts[0]) return i;
    } else if (pParts.length === 2) {
      if (r.province === pParts[0] && r.district === pParts[1]) return i;
      if (!r.district && r.province === pParts[0]) {
        const root = pParts[1].replace(/(시|군|구)$/, "");
        if (root.length >= 2 && title.includes(root)) return i;
      }
    }
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * 거리 + preferred + max_distance_km 모두 통과해야 true.
 * anchor lat/lng 가 비어있으면 거리 검사는 통과로 간주 (지오코딩 전 단계).
 */
export function matchesRegion(
  announcement: Announcement,
  config: AppConfig,
): boolean {
  const inPreferred =
    regionPriority(announcement, config) !== Number.POSITIVE_INFINITY;
  if (!inPreferred) return false;

  const anchor = config.region.anchor;
  if (
    anchor.lat == null ||
    anchor.lng == null ||
    announcement.region.lat == null ||
    announcement.region.lng == null
  ) {
    return true;
  }
  const dist = haversineKm(
    { lat: anchor.lat, lng: anchor.lng },
    { lat: announcement.region.lat, lng: announcement.region.lng },
  );
  return dist <= config.region.max_distance_km;
}
