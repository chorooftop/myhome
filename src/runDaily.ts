import type { AppConfig } from "./config/schema";
import {
  dedupeById,
  dedupeBySimilarTitle,
  fetchAllSources,
} from "./orchestrate/fetchAll";
import { applyFilters } from "./orchestrate/applyFilters";
import { regionPriority } from "./filters/region";
import { loadSeen, saveSeen } from "./store/seen";
import { formatDailyListChunks, formatDailyMessage } from "./notify/format";
import { sendKakaoListMessages, sendKakaoMessage } from "./notify/kakao";
import { logger } from "./utils/log";

export async function runDaily(config: AppConfig): Promise<void> {
  const startedAt = Date.now();
  logger.info(
    { at: new Date(startedAt).toISOString(), user: config.user.name },
    "runDaily 시작",
  );

  // 1. fetch 8개 + flatten + 2단계 dedupe (id → 정정공고/유사 title)
  //    op4 (공공지원민간임대) 만 14일 — 60일 응답 대부분 CLOSED 라 노이즈 (M5 §1)
  const raw = await fetchAllSources({ sinceDays: 60, op4SinceDays: 14 });
  const byId = dedupeById(raw);
  const unique = dedupeBySimilarTitle(byId);
  logger.info(
    { raw: raw.length, byId: byId.length, unique: unique.length },
    "fetch + dedupe 완료",
  );

  // 2. 사용자 자격·지역·면적·키워드 필터
  const matched = applyFilters(unique, config);
  logger.info({ matched: matched.length }, "필터 통과");

  // 3. 이전 알림과 비교 → 신규만
  const seen = loadSeen();
  const fresh = matched.filter((a) => !seen.has(a.id));
  logger.info(
    { fresh: fresh.length, seenSize: seen.size },
    "신규 공고 추출",
  );

  // 4. 정렬: preferred 우선 → 마감일 임박 순
  const sorted = [...fresh].sort((a, b) => {
    const pa = regionPriority(a, config);
    const pb = regionPriority(b, config);
    if (pa !== pb) return pa - pb;
    const ea = a.schedule.applyEndAt ?? "9999-12-31";
    const eb = b.schedule.applyEndAt ?? "9999-12-31";
    return ea.localeCompare(eb);
  });

  // 5. 메시지 포맷 + 발송 (M5 §2)
  //    2건 이상: list 템플릿 청크 (가독성 ↑, 카카오 list 한도 2~5/메시지)
  //    0~1건: text 템플릿 (list 는 contents ≥ 2 필수라 1건 못 보냄)
  const formatOpts = {
    totalNew: fresh.length,
    totalMatched: matched.length,
    highlightKeywords: config.filters.include_keywords,
  };
  if (sorted.length >= 2) {
    const chunks = formatDailyListChunks(sorted, formatOpts);
    await sendKakaoListMessages(chunks);
  } else {
    const message = formatDailyMessage(sorted, formatOpts);
    await sendKakaoMessage(message);
  }

  // 7. seen 갱신 — 매칭된 모든 항목 저장 (다음 회차 중복 방지)
  for (const a of matched) seen.add(a.id);
  saveSeen(seen);

  logger.info(
    { durationMs: Date.now() - startedAt },
    "runDaily 완료",
  );
}
