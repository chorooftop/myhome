# OpenAPI 호출 전략 매핑

> 작성: 2026-05-09 / 5개 API 명세 정독 후 도출.
> **probe 1회 실행 (2026-05-09 19:20)** 으로 wrapper·필드·코드값 확정.
> 본 파일은 §13 OpenAPI Probe 의 **커버리지 결정** 결과이자 `src/sources/dataGoKr.ts` 구현의 청사진.

## 사용자 자격 → 사용 API → 호출 매트릭스

| 자격 / 카테고리 | 1차 사용 API | Operation | 보조 |
|---|---|---|---|
| **청년 매입임대** ⭐ | **15058530** (LH 분양임대공고문) | `lhLeaseNoticeInfo1` (단일) — `UPP_AIS_TP_CD=06` (임대주택) | 15058222 (`AIS_TP_CD=26`) — probe 0건 |
| **청년 전세임대** ⭐ | 15058530 | 임대주택 카테고리에 통합됨 (probe 확인) | 15058222 (`AIS_TP_CD=17`) — probe 0건 |
| **행복주택** ⭐ | 15058530 | `UPP_AIS_TP_CD=06` 임대주택 → `AIS_TP_CD=10` ✅ probe 확인 | |
| **국민임대 / 영구임대 / 공공임대** | 15058530 | 같은 임대주택 카테고리 (`AIS_TP_CD=07/08/09`) ✅ | |
| **통합공공임대** ⭐ 신규 | 15058530 | `AIS_TP_CD=48` (probe 에서 신규 발견 — spec docx 미수록) | |
| **공공분양 (LH)** | 15058530 | `UPP_AIS_TP_CD=05` (분양주택) | |
| **신혼희망타운** | 15058530 | `UPP_AIS_TP_CD=39` 또는 `05` | 15098547 op 1 (`HOUSE_SECD=10`) ✅ probe 에서 인천계양 1건 |
| **APT 공공·민영 분양 (서울 SH 포함)** ⭐ | **15098547** (청약홈) | op 1 `getAPTLttotPblancDetail` ✅ | |
| **민간사전청약** | 15098547 | op 1 (`HOUSE_SECD=09`) | |
| **APT 무순위·잔여세대** | 15098547 | op 3 `getRemndrLttotPblancDetail` ✅ probe 에서 62건 | |
| **공공지원민간임대** (청년·신혼 카테고리 존재) | 15098547 | op 4 `getPblPvtRentLttotPblancDetail` ✅ | 경쟁률 → 15098905 op 3 |
| **오피스텔·도시형생활주택·임대형숙박** | 15098547 | op 2 | |
| **임의공급** | 15098547 | op 5 | |
| **APT 특별공급 신청현황** (청년·생애최초 등) | 15098905 | op 8 `getAPTSpsplyReqstStus` | 사후 분석용 |
| **연령·지역별 통계** | 15110812 | (월 1회) | v1 비범위 |

## 일일 cron 호출 매트릭스 (매일 10:00)

총 **8 회 호출** (30 TPS 한도 멀쩡, 200ms sleep 권장):

| # | API | Op | 핵심 파라미터 | totalCount (2026-05-09) | 목적 |
|---|---|---|---|---|---|
| 1 | 15098547 | op1 APT | `HSSPLY_ADRES~서울`, `RCRIT_PBLANC_DE>=오늘-60일` | **2,760** | 서울 APT 분양 |
| 2 | 15098547 | op1 APT | `HSSPLY_ADRES~경기`, 동일 기간 | (확인 필요) | 경기 APT 분양 |
| 3 | 15098547 | op4 공공지원민간임대 | 동일 기간 | **164** | 청년·신혼 임대 |
| 4 | 15098547 | op3 잔여세대 | 동일 기간 | **1,544** | 무순위 |
| 5 | 15058530 | (단일) | `CNP_CD=11`, `UPP_AIS_TP_CD=06` | (작음, 2건) | 서울 LH 임대 |
| 6 | 15058530 | (단일) | `CNP_CD=41`, `UPP_AIS_TP_CD=06` | (50+건) | 경기 LH 임대 |
| 7 | 15058530 | (단일) | `CNP_CD=11`, `UPP_AIS_TP_CD=05` | 0건 (서울 LH 분양 자체가 적음) | 서울·경기 LH 분양 |
| 8 | 15058222 | (단일) | `AIS_TP_CD=17,26,36` (전세·매입·집주인 임대) | **0건** — 비중 낮춤 | LH 매입/전세 보완 |

> 호출 후 `src/normalize/toAnnouncement.ts` 에서 모두 동일 `Announcement` 스키마로 변환,
> 중복 (`HOUSE_MANAGE_NO+PBLANC_NO` 또는 LH `PAN_ID`) 은 dedupe.
> totalCount 가 perPage(200) 를 초과하는 op1 은 **페이지네이션 필요** (M3 에서 구현).

## 응답 wrapper 형태 (probe 확정)

| API | 형태 | 추출 위치 |
|---|---|---|
| 청약홈 (15098547) | `{currentCount, data:[...], matchCount, page, perPage, totalCount}` | `data` |
| LH 분양임대 (15058530) | `[{dsSch:[]}, {dsList:[...], resHeader:[]}]` (배열!) | `arr.find(.dsList).dsList` |
| LH 청약센터 (15058222) | 동일 (LH 표준) | 결과 0건이면 `dsList` 없이 `[{dsSch:[]}, {resHeader:[]}]` |

→ `src/sources/dataGoKr.ts` 의 `extractItems()` 가 모두 처리.

## 지역코드 통합 매핑 (probe 확정)

| 지역 | 청약홈 `SUBSCRPT_AREA_CODE` | LH `CNP_CD` | 본 사용자 거주관계 |
|---|---|---|---|
| 서울특별시 | **`100`** ✅ | **11** | **해당지역(01)** ⭐ |
| 경기도 | **`410`** ✅ | **41** | **기타지역(02)** — 후순위 |
| 인천광역시 | **`400`** ✅ | **28** | 기타지역 |
| (기타 광역시·도) | — | 26·27·29·30·31·... | — |

> ⚠️ 청약홈은 **`HSSPLY_ADRES::LIKE`** 로 검색해도 인천 등 인접 지역이 일부 섞여 들어옴 (광역 단위 LIKE 의 한계). v1 은 정규화 후 `region.province` 기준으로 재필터 권장.

## 응답 정규화 — 필드 매핑 (probe 확정)

### 청약홈 op1 (APT)
| 필드 | Announcement |
|---|---|
| `HOUSE_MANAGE_NO` + `PBLANC_NO` | `id` (해시) |
| `HOUSE_NM` | `title` |
| `HOUSE_SECD_NM` + `HOUSE_DTL_SECD_NM` | `supplyType` ("APT / 민영" 등) |
| `SUBSCRPT_AREA_CODE_NM` | `region.province` 폴백 |
| `HSSPLY_ADRES` | `region.fullAddress` (split → province/district/dong) |
| `TOT_SUPLY_HSHLDCO` | `units` |
| `RCRIT_PBLANC_DE` (`YYYY-MM-DD`) | `schedule.announcedAt` |
| `RCEPT_BGNDE`/`RCEPT_ENDDE` | `schedule.applyStartAt/EndAt` |
| `SPSPLY_RCEPT_BGNDE`/`ENDDE` | (특공 분기 시 사용) |
| `GNRL_RNK1_*` 6개 + `GNRL_RNK2_*` 6개 | 1·2순위 × (해당지역/기타경기/기타전국) — M3 자격 룰에서 사용 |
| `PBLANC_URL` | `url` |

### 청약홈 op3 (잔여세대) — op1 과 필드 다름!
- 일반 접수: **`GNRL_RCEPT_BGNDE`/`ENDDE`** (op1 의 `RCEPT_BGNDE` 와 다름)
- 청약 접수: `SUBSCRPT_RCEPT_BGNDE`/`ENDDE`
- `HOUSE_DTL_SECD` 필드 없음 (HOUSE_SECD_NM 만)

### 청약홈 op4 (공공지원민간임대) — op1 과 필드 다름!
- 상세구분: **`HOUSE_DETAIL_SECD`/`HOUSE_DETAIL_SECD_NM`** (op1 의 `HOUSE_DTL_SECD` 와 다름!)
- 일반 접수: `SUBSCRPT_RCEPT_BGNDE`/`ENDDE` (RCEPT_BGNDE 없음)
- `RCRIT_PBLANC_DE` 가 **`YYYYMMDD` 압축 포맷** (op1 은 `YYYY-MM-DD`)
- `SEARCH_HOUSE_SECD` (예: "0303") 신규 발견

### LH 분양임대 (15058530) dsList[0]
| 필드 | 값 예시 | Announcement |
|---|---|---|
| `PAN_ID` | `"2015122300019890"` | `id` (LH-LEASE-PAN_ID) |
| `PAN_NM` | `"서울가좌 행복주택 예비입주자 모집공고(2026.05.07)"` | `title` |
| `UPP_AIS_TP_CD`/`UPP_AIS_TP_NM` | `06` / `"임대주택"` | (CD_NM 아닌 NM!) |
| `AIS_TP_CD`/`AIS_TP_CD_NM` | `10` / `"행복주택"` | `supplyType` (1순위) |
| `CNP_CD_NM` | `"서울특별시"` | `region.province` (district 없음!) |
| `PAN_DT` | `"20260507"` (YYYYMMDD) | `schedule.announcedAt` |
| `PAN_NT_ST_DT` | `"2026.05.07"` (YYYY.MM.DD) | announcedAt 폴백 |
| `CLSG_DT` | `"2026.05.21"` (YYYY.MM.DD) | `schedule.applyEndAt` |
| `PAN_SS` | `"공고중"` / `"접수마감"` / `"정정공고중"` | `status` (statusFromPanSs) |
| `DTL_URL` (+ `DTL_URL_MOB`) | `https://apply.lh.or.kr/...` | `url` |

> ⚠️ **LH 응답엔 풀주소·세대수·실제 청약 접수일이 없음**. 상세 PDF 안에 들어있음 → v2 에서 PDF 파서 또는 `PAN_NM` 키워드 추출.

## 날짜 포맷 (probe 확정)

| 출처 | 포맷 | 예시 |
|---|---|---|
| 청약홈 op1, op3 의 `RCRIT_PBLANC_DE`, `RCEPT_*` | `YYYY-MM-DD` | `"2026-04-27"` |
| 청약홈 op4 의 `RCRIT_PBLANC_DE`, `CNTRCT_*` | `YYYYMMDD` | `"20260401"` |
| LH 의 `PAN_DT` | `YYYYMMDD` | `"20260507"` |
| LH 의 `PAN_NT_ST_DT`, `CLSG_DT` | `YYYY.MM.DD` (점 구분!) | `"2026.05.21"` |
| LH 의 `RS_DTTM` (헤더) | `YYYYMMDDHHmmss` | `"20260509072001"` |

→ `src/normalize/toAnnouncement.ts` 의 `normalizeDate()` 가 모두 ISO 로 정규화.

## LH 임대 카테고리 코드 (probe 확정)

`UPP_AIS_TP_CD=06` (임대주택) 안에서:
| 코드 | 명칭 | spec docx 수록 |
|---|---|---|
| 07 | 국민임대 | ✅ |
| 08 | 공공임대 | ✅ |
| 09 | 영구임대 | ✅ |
| 10 | 행복주택 | ✅ |
| 11 | 장기전세 | ✅ |
| 12 | 신축다세대 | ✅ |
| **48** | **통합공공임대** | ❌ (probe 에서 신규 발견) |

## 핵심 결정 (변경 없음)

1. **15098547 (청약홈) + 15058530 (LH 분양임대) 두 API 가 양대 축**.
2. **15058222 는 사실상 비활성** — probe 에서 청년 임대 카테고리 0건. LH 는 분양임대공고문에 통합 노출. 보조 채널로 유지하되 폴링 빈도 낮춤 가능.
3. **15098905 는 사후 경쟁률 한정** — 매일 호출 X.
4. **15110812 는 v1 비범위**.
5. SH 인터넷청약시스템 직접 크롤링은 v2 이후 (15098547 이 SH 공급도 청약홈으로 통합 노출하면 불필요 — probe 에서 서울 SH 공급 잡힘 확인).

## 미해결 (M3 진행 중 보정)

- [x] ~~활용신청 승인 도착~~ ✅ 2026-05-09 받음
- [x] ~~`scripts/probe-openapi.ts` 작성·실행~~ ✅
- [x] ~~지역코드 실값~~ ✅ 서울=100, 경기=410, 인천=400
- [x] ~~LH 응답 필드명~~ ✅ probe 확정
- [x] ~~LH 응답 wrapper 형태~~ ✅ `[{dsSch}, {dsList}]` 배열
- [x] ~~op4 청년/신혼 분리~~ — `HOUSE_DETAIL_SECD=03` 단일값. 분리 안됨, 경쟁률 API(15098905 op8) 사후 매칭으로 대체.
- [ ] **op1 페이지네이션** — totalCount 2760 > perPage 200, M3 에서 페이지 루프 또는 perPage=1000 확장.
- [ ] **HSSPLY_ADRES LIKE 의 노이즈** — "서울" LIKE 에 인천 1건 섞임. 정규화 후 `region.province === "서울특별시"` 재필터 필요.
- [ ] **HSSPLY_ADRES 다중동 처리** — "귤현동, 동양동, ..." 같은 멀티동 케이스 dong 첫 토큰만 잡힘 (`귤현동,` 콤마 포함).
- [ ] **LH region.district 부재** — `PAN_NM` 에서 시·구 키워드 추출 필요 ("서울가좌" → 서대문구, "서울등촌" → 강서구 등 — 매핑 테이블 또는 휴리스틱).
- [ ] **LH 실제 청약 접수일** — 응답엔 게시일·공고마감일만. 본격 청약 접수일은 PDF 안. v2 에서 보강.
