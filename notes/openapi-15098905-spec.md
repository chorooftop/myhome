# OpenAPI 명세 — 청약 경쟁률 + 특별공급 신청현황 (15098905)

> 자동 추출: 2026-05-09 / raw: `notes/openapi-attachments/15098905-swagger.json`

## 메타
- **데이터 ID**: 15098905
- **호스트**: `https://api.odcloud.kr/api`
- **인증**: `serviceKey` (URL Encode)
- **수정일**: 2024-03-19

## 8 Operations

| # | Path | 용도 |
|---|---|---|
| 1 | `/ApplyhomeInfoCmpetRtSvc/v1/getAPTLttotPblancCmpet` | APT 분양정보/경쟁률 |
| 2 | `/ApplyhomeInfoCmpetRtSvc/v1/getUrbtyOfctlLttotPblancCmpet` | 오피스텔/도시형/임대 경쟁률 |
| 3 | `/ApplyhomeInfoCmpetRtSvc/v1/getPblPvtRentLttotPblancCmpet` | ⭐ 공공지원민간임대 경쟁률 (청년/신혼 구분) |
| 4 | `/ApplyhomeInfoCmpetRtSvc/v1/getCancResplLttotPblancCmpet` | 취소후재공급 경쟁률 |
| 5 | `/ApplyhomeInfoCmpetRtSvc/v1/getRemndrLttotPblancCmpet` | 잔여세대 경쟁률 |
| 6 | `/ApplyhomeInfoCmpetRtSvc/v1/getAptLttotPblancScore` | APT 당첨가점 |
| 7 | `/ApplyhomeInfoCmpetRtSvc/v1/getOPTLttotPblancCmpet` | 임의공급 경쟁률 |
| 8 | `/ApplyhomeInfoCmpetRtSvc/v1/getAPTSpsplyReqstStus` | ⭐ APT **특별공급 신청현황** |

## 핵심 코드 값
- **거주코드** `RESIDE_SECD` (op 1, 6 등):
  - `01` 해당지역 (사용자 본인 = 서울 청약 시)
  - `02` 기타지역 (사용자 본인 = 경기·인천·지방 청약 시)
  - `03` 기타경기 (서울·인천 청약에서 경기 거주자에게만 의미 있음)
- **공급유형코드** `SPSPLY_KND_CODE` (op 3):
  - `00` 일반공급 / `SY` 청년 / `SN` 신혼부부 / `SO` 고령자

## 응답 핵심 필드 (op 1 = APT 경쟁률 모델 기준, 10개)
- `HOUSE_MANAGE_NO`, `PBLANC_NO`, `MODEL_NO`, `HOUSE_TY` — 식별·평형
- `SUPLY_HSHLDCO` — 공급세대수
- `SUBSCRPT_RANK_CODE` — 순위 (1, 2)
- `RESIDE_SECD` / `RESIDE_SENM` — 거주구분
- `REQ_CNT` — 접수건수
- `CMPET_RATE` — 경쟁률

## 본 프로젝트 활용
- **사후 분석/리포트** 위주 — "이 공고의 청년 특공 경쟁률은 X 였다" 메시지 구성에 사용.
- 매일 호출 ❌ 필요 없음. 신청 종료 후 1회만 호출.
- M3 단계에선 호출 코드만 깔아두고 실제 사용은 M4+ 메시지 포맷터에서.

## 미해결
- [ ] op 8 (특공 신청현황) 의 응답 필드 구조 확인.
- [ ] op 3 (공공지원민간임대) 의 청년/신혼 분리 응답 키 확인.
