export type AnnouncementStatus = "OPEN" | "UPCOMING" | "CLOSED";

export type AnnouncementSource =
  | "CHEONGYAK"
  | "LH"
  | "SH"
  | "DATA_GO_KR"
  | "MYHOME";

export interface AnnouncementRegion {
  province: string;
  district: string;
  dong?: string;
  fullAddress: string;
  lat?: number;
  lng?: number;
}

export interface AnnouncementSchedule {
  announcedAt?: string;
  applyStartAt?: string;
  applyEndAt?: string;
  resultAt?: string;
}

export interface AnnouncementArea {
  min: number;
  max: number;
}

export interface Announcement {
  id: string;
  source: AnnouncementSource;
  title: string;
  supplyType: string;
  eligibilityTags: string[];
  region: AnnouncementRegion;
  units: number;
  areaM2?: AnnouncementArea;
  schedule: AnnouncementSchedule;
  status: AnnouncementStatus;
  url: string;
  raw?: unknown;
}
