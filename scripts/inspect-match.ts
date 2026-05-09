import "dotenv/config";
import { loadConfig } from "../src/config/load";
import {
  dedupeById,
  dedupeBySimilarTitle,
  fetchAllSources,
} from "../src/orchestrate/fetchAll";
import { applyFilters } from "../src/orchestrate/applyFilters";

async function main(): Promise<void> {
  const config = loadConfig();
  const raw = await fetchAllSources({ sinceDays: 60, op4SinceDays: 14 });
  const unique = dedupeBySimilarTitle(dedupeById(raw));
  const matched = applyFilters(unique, config);

  const provinces = new Map<string, number>();
  for (const a of matched) {
    const k = a.region.province || "(빈값)";
    provinces.set(k, (provinces.get(k) ?? 0) + 1);
  }

  console.log("─── matched province 분포 ───");
  for (const [p, n] of [...provinces].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${p}: ${n}`);
  }

  const out = matched.filter(
    (a) =>
      a.region.province !== "서울특별시" && a.region.province !== "경기도",
  );
  if (out.length > 0) {
    console.log("\n─── preferred provinces 외부 항목 (노이즈 후보) ───");
    for (const a of out) {
      console.log(`  [${a.source}] ${a.title}`);
      console.log(`    province="${a.region.province}" district="${a.region.district}" full="${a.region.fullAddress}"`);
    }
  } else {
    console.log("\n외부 province 없음 — 노이즈 0");
  }

  const tagCounts = new Map<string, number>();
  for (const a of matched) {
    for (const t of a.eligibilityTags) {
      tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    }
  }
  if (tagCounts.size > 0) {
    console.log("\n─── matched eligibilityTags 분포 ───");
    for (const [t, n] of [...tagCounts].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${t}: ${n}`);
    }
  } else {
    console.log("\neligibilityTags 가 부여된 항목 없음.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
