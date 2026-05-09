# OpenAPI 명세 — LH 분양임대공고문 조회 서비스 (15058530) ⭐

> 자동 추출: 2026-05-09 / 출처: `OpenAPI활용가이드_한국토지주택공사_분양임대공고조회_20260316.docx`
> raw: `notes/openapi-attachments/15058530-LH-분양임대공고문.{docx,txt}`

## 메타
- **데이터 ID**: 15058530
- **수정일**: **2026-03-17** (가장 최신, 활성 우선)
- **API명(영문)**: `lhLeaseNoticeInfo1`
- **Endpoint**: `http://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1`
- **인증**: `serviceKey` (URL Encode)
- **응답 포맷**: JSON
- **트래픽**: 30 TPS / 4000 byte / 평균 500ms
- **갱신 주기**: 수시

## 1 Operation: 분양임대공고문 목록 조회

### 요청 파라미터
| 항목 | 영문 | 필수 | 크기 | 설명 / 예시 |
|---|---|---|---|---|
| 인증키 | `serviceKey` | ✅ | 100 | 공공데이터포털 발급 |
| 페이지 사이즈 | `PG_SZ` | ✅ | 4 | 예: `10` |
| 페이지 번호 | `PAGE` | ✅ | 4 | 예: `1` |
| **게시일 시작** | `PAN_ST_DT` | ✅ | 8 | `YYYYMMDD`, 초기값 = 현재일 -2개월 |
| **게시일 종료** | `PAN_ED_DT` | ✅ | 8 | `YYYYMMDD`, 초기값 = 현재일 |
| 공고명 | `PAN_NM` | ⚪ | 50 | 부분일치 검색 |
| 공고유형코드 | `UPP_AIS_TP_CD` | ⚪ | 10 | 아래 표 참조 |
| 지역코드 | `CNP_CD` | ⚪ | 10 | 아래 표 참조 |
| 공고상태코드 | `PAN_SS` | ⚪ | 10 | `공고중` / `접수중` / `접수마감` / `상담요청` / `정정공고중` |
| 마감일 시작 | `CLSG_ST_DT` | ⚪ | 8 | `YYYYMMDD` |
| 마감일 종료 | `CLSG_ED_DT` | ⚪ | 8 | `YYYYMMDD` |

### 공고유형코드 `UPP_AIS_TP_CD`
| 코드 | 설명 |
|---|---|
| 01 | 토지 |
| 05 | 분양주택 |
| 06 | **임대주택** ⭐ (국민임대, 영구임대, 행복주택 등 포함 추정) |
| 13 | 주거복지 |
| 22 | 상가 |
| 39 | 신혼희망타운 |

### 지역코드 `CNP_CD`
| 코드 | 설명 |
|---|---|
| 11 | **서울특별시** ⭐ |
| 41 | **경기도** ⭐ |
| 28 | 인천광역시 |
| 26 | 부산 / 27 대구 / 29 광주 / 30 대전 / 31 울산 |
| 36110 | 세종 |
| 42 강원 / 43 충북 / 44 충남 / 52 전북 / 46 전남 / 47 경북 / 48 경남 / 50 제주 |

### 응답 필드 (확인된 항목 일부)
- `SS_CODE` — 결과코드 (`Y` 정상)
- `RS_DTTM` — 출력일시 (`YYYYMMDDHHMMSS`)
- `RNUM` — 행 번호
- (이후 공고 단위 필드들 — txt 256라인 이후 참조 필요)

> 응답 필드의 전체 목록은 `notes/openapi-attachments/15058530-LH-분양임대공고문.txt` 250라인 이후 참고. probe 단계에서 raw 응답 1건 받아 매핑 표 확정.

## 본 프로젝트 호출 권장 (사용자 = 청년 매입임대 + 행복주택 핵심 타깃)

```bash
# 매일 호출: 서울 + 경기 임대주택, 최근 2개월
ENC_KEY=$(printf %s "$DATA_GO_KR_KEY" | jq -sRr @uri)

curl -G "http://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1" \
  --data "serviceKey=${ENC_KEY}" \
  --data "PG_SZ=50" \
  --data "PAGE=1" \
  --data "PAN_ST_DT=20260309" \
  --data "PAN_ED_DT=20260509" \
  --data "UPP_AIS_TP_CD=06" \
  --data "CNP_CD=11"

# 같은 식으로 CNP_CD=41 (경기), UPP_AIS_TP_CD=05/39 (분양/신혼희망타운) 도 추가 호출.
```

> 매일 알림용 호출은 **지역×유형 매트릭스** 로 4~6번 분할 호출. 30 TPS 한도라 동시성 신경 X.

## Announcement 매핑 (잠정 — probe 후 확정)
| 응답 필드 | Announcement |
|---|---|
| 공고번호 (필드명 미확인) | `id` 일부 |
| 공고명 | `title` |
| `UPP_AIS_TP_CD_NM` | `supplyType` |
| `CNP_CD_NM` | `region.province` |
| 게시일 | `schedule.announcedAt` |
| 접수기간 시작/종료 | `schedule.applyStartAt/EndAt` |
| `PAN_SS` | `status` (공고중→UPCOMING, 접수중→OPEN, 접수마감→CLOSED) |

## 미해결
- [ ] **응답 본문 필드명** (txt 250라인 이후 정독 또는 1회 probe 호출).
- [ ] **임대주택 (06) 의 청년·신혼 구분** 이 응답에 있는지 — 없으면 LH 단지명/공고명에서 키워드 추론 필요.
- [ ] **공고 상세 URL** 필드 (LH 청약플러스로 deep-link 가능한지).
