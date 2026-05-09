import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { logger } from "../utils/log";

const TOKEN_PATH = "data/kakao-tokens.json";
const TOKEN_URL = "https://kauth.kakao.com/oauth/token";
const SAFETY_MS = 60 * 1000; // 만료 1분 전부터 갱신

export interface KakaoTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  refresh_token_expires_at: number;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
}

export function loadTokens(): KakaoTokens | null {
  if (!existsSync(TOKEN_PATH)) return null;
  try {
    return JSON.parse(readFileSync(TOKEN_PATH, "utf8")) as KakaoTokens;
  } catch (err) {
    logger.error({ err }, "kakao-tokens.json 파싱 실패");
    return null;
  }
}

export function saveTokens(tokens: KakaoTokens): void {
  const dir = dirname(TOKEN_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2), "utf8");
}

export async function exchangeCodeForTokens(code: string): Promise<KakaoTokens> {
  const restKey = requireEnv("KAKAO_REST_API_KEY");
  const redirectUri = process.env.KAKAO_REDIRECT_URI ?? "http://localhost:3000/oauth";

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: restKey,
    redirect_uri: redirectUri,
    code,
  });
  if (process.env.KAKAO_CLIENT_SECRET) {
    body.set("client_secret", process.env.KAKAO_CLIENT_SECRET);
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body,
  });
  if (!res.ok) {
    throw new Error(`Kakao 토큰 교환 실패: ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as TokenResponse;
  if (!json.refresh_token) {
    throw new Error("응답에 refresh_token 이 없습니다 — talk_message scope 가 활성화돼 있는지 확인하세요.");
  }

  const now = Date.now();
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_at: now + json.expires_in * 1000,
    refresh_token_expires_at:
      now + (json.refresh_token_expires_in ?? 60 * 24 * 3600) * 1000,
  };
}

async function refreshAccessToken(tokens: KakaoTokens): Promise<KakaoTokens> {
  const restKey = requireEnv("KAKAO_REST_API_KEY");

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: restKey,
    refresh_token: tokens.refresh_token,
  });
  if (process.env.KAKAO_CLIENT_SECRET) {
    body.set("client_secret", process.env.KAKAO_CLIENT_SECRET);
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body,
  });
  if (!res.ok) {
    throw new Error(`Kakao access_token 갱신 실패: ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as TokenResponse;

  const now = Date.now();
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token ?? tokens.refresh_token,
    expires_at: now + json.expires_in * 1000,
    refresh_token_expires_at:
      json.refresh_token_expires_in != null
        ? now + json.refresh_token_expires_in * 1000
        : tokens.refresh_token_expires_at,
  };
}

export async function ensureFreshAccessToken(): Promise<string | null> {
  const tokens = loadTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expires_at - SAFETY_MS) {
    return tokens.access_token;
  }
  logger.info("Kakao access_token 만료 — refresh_token 으로 갱신");
  const refreshed = await refreshAccessToken(tokens);
  saveTokens(refreshed);
  return refreshed.access_token;
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 미설정`);
  return v;
}
