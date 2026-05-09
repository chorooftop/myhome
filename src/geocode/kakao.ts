import { logger } from "../utils/log";

export interface LatLng {
  lat: number;
  lng: number;
}

const KAKAO_GEOCODE_URL = "https://dapi.kakao.com/v2/local/search/address.json";

interface KakaoAddressResponse {
  documents: Array<{ x: string; y: string }>;
}

export async function geocode(address: string): Promise<LatLng | null> {
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) {
    logger.warn({ address }, "KAKAO_REST_API_KEY 미설정 — geocode 스킵");
    return null;
  }

  const url = new URL(KAKAO_GEOCODE_URL);
  url.searchParams.set("query", address);

  const res = await fetch(url, {
    headers: { Authorization: `KakaoAK ${key}` },
  });
  if (!res.ok) {
    logger.error({ status: res.status, address }, "Kakao geocode 실패");
    return null;
  }

  const json = (await res.json()) as KakaoAddressResponse;
  const first = json.documents[0];
  if (!first) return null;
  return { lat: Number(first.y), lng: Number(first.x) };
}
