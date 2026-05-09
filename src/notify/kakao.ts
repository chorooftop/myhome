import { logger } from "../utils/log";
import { ensureFreshAccessToken } from "./kakaoAuth";

const SEND_URL = "https://kapi.kakao.com/v2/api/talk/memo/default/send";

// "나에게 보내기" text 템플릿 본문 한도. 실제 카카오 한도(약 200자)보다 약간 보수적.
// 매칭 0~1건일 때만 사용 — 2건 이상은 list 템플릿 사용.
const TEXT_MAX = 200;

export interface KakaoSendOpts {
  link?: { web_url?: string; mobile_web_url?: string };
}

/** Kakao 메시지 객체 안의 link — list/text 공통. */
export interface KakaoLink {
  web_url: string;
  mobile_web_url: string;
}

/** Kakao list 템플릿 contents 한 항목 (2~5개 필수, 5개 한도). */
export interface KakaoListItem {
  title: string;
  description?: string;
  link: KakaoLink;
}

/** Kakao list 템플릿 한 메시지. */
export interface KakaoListTemplate {
  header_title: string;
  header_link: KakaoLink;
  contents: KakaoListItem[];
}

export async function sendKakaoMessage(
  text: string,
  opts: KakaoSendOpts = {},
): Promise<void> {
  const accessToken = await ensureFreshAccessToken();
  if (!accessToken) {
    logger.warn(
      "Kakao access token 없음 — 발송 대신 로그로 출력합니다. `npm run kakao:auth` 를 먼저 실행하세요.",
    );
    logger.info({ kakaoSimulated: text }, "카카오톡(시뮬레이션)");
    return;
  }

  const chunks = chunkText(text, TEXT_MAX);
  const fallbackUrl = "https://www.applyhome.co.kr";

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const templateObject = {
      object_type: "text",
      text: chunk,
      link: {
        web_url: opts.link?.web_url ?? fallbackUrl,
        mobile_web_url: opts.link?.mobile_web_url ?? fallbackUrl,
      },
    };

    const body = new URLSearchParams({
      template_object: JSON.stringify(templateObject),
    });

    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body,
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(
        `Kakao memo 발송 실패 (${i + 1}/${chunks.length}): ${res.status} ${errBody}`,
      );
    }
  }

  logger.info({ chunks: chunks.length }, "카카오톡 발송 완료");
}

/**
 * Kakao list 템플릿 다건 발송 — 매칭 ≥ 2건일 때 사용.
 * - 카카오 list 템플릿은 contents 2~5개 필수 한도. 호출자가 chunking 책임.
 * - 토큰 없으면 시뮬레이션 (text 와 동일 정책).
 */
export async function sendKakaoListMessages(
  templates: KakaoListTemplate[],
): Promise<void> {
  const accessToken = await ensureFreshAccessToken();
  if (!accessToken) {
    logger.warn(
      "Kakao access token 없음 — 발송 대신 로그로 출력합니다. `npm run kakao:auth` 를 먼저 실행하세요.",
    );
    logger.info(
      { kakaoSimulatedListChunks: templates.length },
      "카카오톡 list(시뮬레이션)",
    );
    return;
  }

  for (let i = 0; i < templates.length; i++) {
    const t = templates[i];
    if (t.contents.length < 2 || t.contents.length > 5) {
      throw new Error(
        `Kakao list 템플릿 contents 한도 위반 (chunk ${i + 1}: ${t.contents.length}개) — 2~5 범위 필요`,
      );
    }
    const templateObject = {
      object_type: "list",
      header_title: t.header_title,
      header_link: t.header_link,
      contents: t.contents,
    };

    const body = new URLSearchParams({
      template_object: JSON.stringify(templateObject),
    });

    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body,
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(
        `Kakao list 발송 실패 (${i + 1}/${templates.length}): ${res.status} ${errBody}`,
      );
    }
  }

  logger.info({ chunks: templates.length }, "카카오톡 list 발송 완료");
}

/**
 * 카카오 text 한도(max) 안에서 라인 단위로 잘라 분할.
 * - 라인 경계를 보존해 공고 정보가 중간에 끊기지 않도록.
 * - 한 라인이 max 초과면 어쩔 수 없이 char 분할.
 */
export function chunkText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const lines = text.split("\n");
  const chunks: string[] = [];
  let cur = "";
  for (const line of lines) {
    const candidate = cur ? `${cur}\n${line}` : line;
    if (candidate.length <= max) {
      cur = candidate;
      continue;
    }
    if (cur) chunks.push(cur);
    if (line.length <= max) {
      cur = line;
    } else {
      // 한 라인이 max 초과 — char 분할
      let pos = 0;
      while (pos < line.length) {
        chunks.push(line.slice(pos, pos + max));
        pos += max;
      }
      cur = "";
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}
