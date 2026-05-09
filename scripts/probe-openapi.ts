/**
 * 단발 probe — 활용신청 승인 직후 1회 실행.
 * notes/openapi-mapping.md "일일 cron 호출 매트릭스" 의 8개 호출을 그대로 발사,
 * raw 응답을 notes/openapi-{id}-{operation}-sample.json 으로 덤프.
 *
 *   npm run probe:openapi
 *
 * 결과를 보고 normalize 분기·지역코드 실값 등을 확정한다.
 */

import { config as loadDotenv } from "dotenv";
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  buildAptDetailUrl,
  buildLhCenterNoticeUrl,
  buildLhLeaseNoticeUrl,
  buildPblPvtRentUrl,
  buildRemndrUrl,
} from "../src/sources/dataGoKr";
import { logger } from "../src/utils/log";

loadDotenv();

if (!process.env.DATA_GO_KR_KEY) {
  logger.error(".env 의 DATA_GO_KR_KEY 가 비어 있습니다. 활용신청 승인 후 키를 채우세요.");
  process.exit(1);
}

const NOTES_DIR = resolve(process.cwd(), "notes");
const SLEEP_MS = 200; // 30 TPS 한도 안전

interface ProbeCall {
  /** 결과 파일에 쓰일 식별자: openapi-{id}-{operation}-sample.json */
  id: string;
  operation: string;
  url: string;
  description: string;
}

function buildCalls(): ProbeCall[] {
  // 모집공고일 기준 최근 60일
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

  return [
    {
      id: "15098547",
      operation: "op1-apt-seoul",
      url: buildAptDetailUrl({ since, addressLike: "서울" }),
      description: "청약홈 APT 분양 / 서울 LIKE",
    },
    {
      id: "15098547",
      operation: "op1-apt-gyeonggi",
      url: buildAptDetailUrl({ since, addressLike: "경기" }),
      description: "청약홈 APT 분양 / 경기 LIKE",
    },
    {
      id: "15098547",
      operation: "op4-pblpvtrent",
      url: buildPblPvtRentUrl({ since }),
      description: "청약홈 공공지원민간임대",
    },
    {
      id: "15098547",
      operation: "op3-remndr",
      url: buildRemndrUrl({ since }),
      description: "청약홈 잔여세대 (무순위)",
    },
    {
      id: "15058530",
      operation: "lhlease-seoul-rent",
      url: buildLhLeaseNoticeUrl({ since, cnpCd: "11", uppAisTpCd: "06" }),
      description: "LH 분양임대공고문 / 서울 임대주택",
    },
    {
      id: "15058530",
      operation: "lhlease-gyeonggi-rent",
      url: buildLhLeaseNoticeUrl({ since, cnpCd: "41", uppAisTpCd: "06" }),
      description: "LH 분양임대공고문 / 경기 임대주택",
    },
    {
      id: "15058530",
      operation: "lhlease-seoul-sale",
      url: buildLhLeaseNoticeUrl({ since, cnpCd: "11", uppAisTpCd: "05" }),
      description: "LH 분양임대공고문 / 서울 분양주택",
    },
    {
      id: "15058222",
      operation: "lhcenter-buy-rent",
      url: buildLhCenterNoticeUrl({
        since,
        aisTpCds: ["17", "26", "36"], // 전세임대 / 매입임대 / 집주인임대
      }),
      description: "LH 청약센터 공지 / 매입·전세·집주인 임대",
    },
  ];
}

async function ensureDir(filePath: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
}

function maskUrl(url: string): string {
  return url.replace(/serviceKey=[^&]+/, "serviceKey=***");
}

interface ProbeResult {
  call: ProbeCall;
  ok: boolean;
  status?: number;
  bytes?: number;
  error?: string;
  outFile: string;
}

async function probeOne(call: ProbeCall): Promise<ProbeResult> {
  const outFile = resolve(
    NOTES_DIR,
    `openapi-${call.id}-${call.operation}-sample.json`,
  );
  try {
    const res = await fetch(call.url, {
      headers: { "User-Agent": "myhouse-bot/0.1 probe" },
    });
    const body = await res.text();
    await ensureDir(outFile);
    // raw 그대로 저장 — JSON 이 아니어도 (XML/HTML 에러) 보존
    let toWrite = body;
    try {
      toWrite = JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      // pass: JSON 아니면 그대로
    }
    await writeFile(outFile, toWrite, "utf-8");
    return {
      call,
      ok: res.ok,
      status: res.status,
      bytes: body.length,
      outFile,
    };
  } catch (err) {
    return {
      call,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      outFile,
    };
  }
}

async function main(): Promise<void> {
  const calls = buildCalls();
  logger.info({ count: calls.length }, "probe 시작");

  const results: ProbeResult[] = [];
  for (const call of calls) {
    logger.info({ op: call.operation, url: maskUrl(call.url) }, call.description);
    const result = await probeOne(call);
    results.push(result);
    if (result.ok) {
      logger.info(
        { op: call.operation, status: result.status, bytes: result.bytes, file: result.outFile },
        "OK",
      );
    } else {
      logger.warn(
        { op: call.operation, status: result.status, error: result.error },
        "FAIL",
      );
    }
    await new Promise((r) => setTimeout(r, SLEEP_MS));
  }

  const ok = results.filter((r) => r.ok).length;
  logger.info({ ok, total: results.length }, "probe 완료");
  if (ok < results.length) {
    process.exit(2);
  }
}

main().catch((err) => {
  logger.error({ err }, "probe 치명적 오류");
  process.exit(1);
});
