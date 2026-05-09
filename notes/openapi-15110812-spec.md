# OpenAPI 명세 — 청약 신청·당첨자 정보 (15110812)

> 자동 추출: 2026-05-09 / raw: `notes/openapi-attachments/15110812-swagger.json`

## 메타
- **데이터 ID**: 15110812
- **호스트**: `https://api.odcloud.kr/api`
- **수정일**: 2023-05-19
- **성격**: 통계성 (월 단위 집계). 본 프로젝트의 일일 알림과 결이 다름 → **후순위**.

## 6 Operations

| Path | 설명 |
|---|---|
| `/ApplyhomeStatSvc/v1/getAPTReqstAreaStat` | 지역별 신청자 (월별 / 30·40·50·60대 buckets) |
| `/ApplyhomeStatSvc/v1/getAPTReqstAgeStat` | 연령별 신청자 |
| `/ApplyhomeStatSvc/v1/getAPTPrzwnerAreaStat` | 지역별 당첨자 |
| `/ApplyhomeStatSvc/v1/getAPTPrzwnerAgeStat` | 연령별 당첨자 |
| `/ApplyhomeStatSvc/v1/getAPTCmpetrtAreaStat` | 지역별 경쟁률 |
| `/ApplyhomeStatSvc/v1/getAPTApsPrzwnerStat` | 지역별 가점제 당첨자 |

## 공통 필터
- `cond[STAT_DE::GTE]` / `LTE` — 제공연월 (`YYYYMM`)
- `cond[SUBSCRPT_AREA_CODE::EQ]` — 공급지역코드
- (가점제 op만) `cond[RESIDE_SECD::EQ]` — `01` 해당 / `02` 기타 / `03` 기타경기

## 응답 예시 (지역별 신청자)
- `STAT_DE` (YYYYMM)
- `SUBSCRPT_AREA_CODE` / `SUBSCRPT_AREA_CODE_NM`
- `AGE_30` / `AGE_40` / `AGE_50` / `AGE_60` — 연령대별 신청건수

## 본 프로젝트 활용
- **v1 범위 아님**. 활용신청만 해두고 코드 stub 만 유지.
- 향후: 만 30세 사용자 입장에서 "이 지역 30대 평균 가점·경쟁률" 같은 컨텍스트 한 줄을 메시지에 추가할 때 사용.
- 호출 빈도: **월 1회면 충분**.
