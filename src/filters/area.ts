import type { Announcement } from "../types/announcement";
import type { AppConfig } from "../config/schema";

export function matchesArea(
  announcement: Announcement,
  config: AppConfig,
): boolean {
  if (!announcement.areaM2) return true;
  return (
    announcement.areaM2.max >= config.filters.min_area_m2 &&
    announcement.areaM2.min <= config.filters.max_area_m2
  );
}
