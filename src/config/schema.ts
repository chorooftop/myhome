import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 형식이어야 합니다");

export const configSchema = z.object({
  user: z.object({
    name: z.string(),
    birth_date: isoDate,
    household_size: z.number().int().positive(),
    marital_status: z.enum(["single", "engaged", "married_under_7y", "married"]),
    has_owned_house: z.boolean(),
    current_residence: z.object({
      province: z.string(),
      district: z.string(),
      dong: z.string().optional(),
      moved_in_at: isoDate,
    }),
  }),
  eligibility: z.array(z.string()).min(1),
  supply_types: z.array(z.string()).min(1),
  region: z.object({
    anchor: z.object({
      address: z.string(),
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    }),
    preferred: z.array(z.string()).min(1),
    max_distance_km: z.number().positive(),
  }),
  filters: z.object({
    min_area_m2: z.number().nonnegative(),
    max_area_m2: z.number().positive(),
    exclude_keywords: z.array(z.string()).default([]),
    include_keywords: z.array(z.string()).default([]),
  }),
  notification: z.object({
    channel: z.literal("kakao"),
    schedule_cron: z.string(),
    timezone: z.string(),
    remind_before_days: z.array(z.number().int().nonnegative()),
  }),
});

export type AppConfig = z.infer<typeof configSchema>;
