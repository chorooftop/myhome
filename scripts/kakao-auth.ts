import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { exchangeCodeForTokens, saveTokens } from "../src/notify/kakaoAuth";

async function main(): Promise<void> {
  const restKey = process.env.KAKAO_REST_API_KEY;
  if (!restKey) {
    console.error("❌ KAKAO_REST_API_KEY 가 .env 에 없습니다. env.example 참고.");
    process.exit(1);
  }
  const redirectUri =
    process.env.KAKAO_REDIRECT_URI ?? "http://localhost:3000/oauth";

  const authUrl = new URL("https://kauth.kakao.com/oauth/authorize");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", restKey);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "talk_message");

  console.log("\n────────────── 카카오 OAuth 인증 (1회성) ──────────────\n");
  console.log("1) 아래 URL 을 브라우저에서 열고 동의해주세요:\n");
  console.log("   " + authUrl.toString());
  console.log(
    "\n2) 동의 후 브라우저가 redirect 됩니다. 페이지는 404 처럼 보일 수 있습니다 — 그게 정상.",
  );
  console.log(
    "   주소창의 ?code=XXXXXXX 부분에서 code 값만 복사하세요.\n",
  );

  const rl = createInterface({ input, output });
  const code = (await rl.question("3) 받은 code 를 붙여넣고 Enter: ")).trim();
  rl.close();

  if (!code) {
    console.error("❌ code 가 비어있습니다.");
    process.exit(1);
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    saveTokens(tokens);
    console.log("\n✅ 인증 완료 — data/kakao-tokens.json 에 저장됨.");
    console.log(
      `   access_token 만료: ${new Date(tokens.expires_at).toLocaleString("ko-KR")}`,
    );
    console.log(
      `   refresh_token 만료: ${new Date(tokens.refresh_token_expires_at).toLocaleString("ko-KR")}`,
    );
    console.log(
      "\n매일 호출 시 access_token 자동 갱신, refresh_token 도 만료 1개월 전에 자동 연장됩니다.",
    );
    console.log("\n다음: `npm run dev` 로 hello world 카톡 발송 테스트.\n");
  } catch (err) {
    console.error("\n❌ 토큰 교환 실패:", err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
