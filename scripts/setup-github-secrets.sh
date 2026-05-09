#!/usr/bin/env bash
# 첫 1회 실행 — .env / data/kakao-tokens.json / config.yaml 을
# GitHub Secrets 로 일괄 업로드.
#
# 사전조건:
#   1. gh CLI 설치 + 로그인  (`brew install gh && gh auth login`)
#   2. 깃 저장소 + GitHub remote 연결 완료 (gh repo create 또는 git remote add origin ...)
#   3. .env 에 DATA_GO_KR_KEY / KAKAO_REST_API_KEY / KAKAO_CLIENT_SECRET 채워짐
#   4. data/kakao-tokens.json 발급 완료 (`npm run kakao:auth`)
#   5. config.yaml 작성 완료 (실제 값)
#
# 추가 옵션:
#   GH_PAT_SECRETS_WRITE — fine-grained PAT (Repository secrets: Read/Write).
#     워크플로우가 토큰 회전 시 자기 자신의 KAKAO_TOKENS_B64 를 갱신하기 위함.
#     비워도 됨 — 그 경우 회전 시 매번 수동 재업로드 필요.

set -euo pipefail
cd "$(dirname "$0")/.."

bold() { printf '\033[1m%s\033[0m\n' "$1"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$1"; }
err()  { printf '  \033[31m✗\033[0m %s\n' "$1" >&2; }

# 1. gh 가용성
if ! command -v gh >/dev/null 2>&1; then
  err "gh CLI 미설치 — https://cli.github.com 에서 설치 후 'gh auth login' 하세요."
  exit 1
fi
if ! gh auth status >/dev/null 2>&1; then
  err "gh 미인증 — 'gh auth login' 후 다시 실행하세요."
  exit 1
fi

REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || true)
if [ -z "$REPO" ]; then
  err "현재 디렉터리가 GitHub 저장소가 아닙니다. 'gh repo create' 또는 'git remote add origin git@github.com:OWNER/REPO.git' 후 push 먼저."
  exit 1
fi
bold "→ 대상 저장소: $REPO"

# 2. .env 로드
if [ ! -f .env ]; then
  err ".env 가 없습니다 — env.example 참고하여 생성하세요."
  exit 1
fi
# shellcheck disable=SC1091
set -a; . ./.env; set +a

require_var() {
  local name=$1
  if [ -z "${!name:-}" ]; then
    err "$name 가 .env 에 비어 있습니다."
    exit 1
  fi
}
require_var DATA_GO_KR_KEY
require_var KAKAO_REST_API_KEY
require_var KAKAO_CLIENT_SECRET

# 3. 파일 존재 확인
if [ ! -f data/kakao-tokens.json ]; then
  err "data/kakao-tokens.json 이 없습니다 — 'npm run kakao:auth' 먼저 실행."
  exit 1
fi
if [ ! -f config.yaml ]; then
  err "config.yaml 이 없습니다."
  exit 1
fi

# 4. PAT 안내 + 입력
echo
bold "─── 카카오 토큰 자동 회전을 위한 PAT (선택) ───"
cat <<'EOF'
워크플로우가 자기 자신의 KAKAO_TOKENS_B64 secret 을 갱신하려면 PAT 가 필요합니다.

  1) GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens
  2) "Generate new token"
     - Repository access: Only select repositories → 본 저장소 선택
     - Permissions → Repository → Secrets: Read and write
  3) 발급된 토큰을 아래에 붙여넣기 (입력 시 화면에 표시되지 않음).

비워두면 회전 감지만 하고 경고만 남깁니다 (수동 재업로드 필요).
EOF
read -r -s -p "GH_PAT_SECRETS_WRITE: " GH_PAT_SECRETS_WRITE
echo
if [ -z "$GH_PAT_SECRETS_WRITE" ]; then
  warn "PAT 비움 — 자동 회전 비활성. 토큰 회전 시 'npm run kakao:auth' 후 본 스크립트 재실행 필요."
fi

# 5. 업로드
set_secret() {
  local name=$1
  local value=$2
  printf '%s' "$value" | gh secret set "$name" -R "$REPO" >/dev/null
  ok "$name"
}

# macOS 의 base64 는 -w0 가 없음 → 줄바꿈 제거.
b64_oneline() { base64 < "$1" | tr -d '\n'; }

echo
bold "─── Secrets 업로드 ───"
set_secret DATA_GO_KR_KEY      "$DATA_GO_KR_KEY"
set_secret KAKAO_REST_API_KEY  "$KAKAO_REST_API_KEY"
set_secret KAKAO_CLIENT_SECRET "$KAKAO_CLIENT_SECRET"
set_secret KAKAO_TOKENS_B64    "$(b64_oneline data/kakao-tokens.json)"
set_secret CONFIG_YAML         "$(cat config.yaml)"

if [ -n "$GH_PAT_SECRETS_WRITE" ]; then
  set_secret GH_PAT_SECRETS_WRITE "$GH_PAT_SECRETS_WRITE"
fi

echo
bold "✅ 업로드 완료."
echo
echo "다음:"
echo "  - 워크플로우 수동 트리거: gh workflow run daily.yml -R $REPO"
echo "  - 또는 GitHub UI: Actions → daily → Run workflow"
echo "  - 매일 10:00 KST 자동 실행 (GitHub cron, ±10분 정확도)"
