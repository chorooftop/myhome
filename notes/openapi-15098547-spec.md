# OpenAPI 명세 — 청약홈 분양정보 조회 서비스 (15098547)

> 자동 추출: 2026-05-09 / 출처: data.go.kr swagger (`infuser.odcloud.kr/api/stages/37000/api-docs`)
> raw: `notes/openapi-attachments/15098547-swagger.json`

## 메타
- **데이터 ID**: 15098547
- **제목**: 한국부동산원_청약홈 분양정보 조회 서비스
- **호스트**: `https://api.odcloud.kr/api`
- **인증**: query string `serviceKey` (URL Encode 된 인증키)
- **응답 포맷**: JSON 기본, `returnType=XML` 지정 시 XML
- **트래픽**: 개발 40,000 req/일 (운영은 활용사례 등록 후 증액 가능)
- **서비스 수정일**: 2024-03-19

## 10 Operations (모두 GET)

| # | Path | 카테고리 |
|---|---|---|
| 1 | `/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail` | ⭐ APT 상세조회 (민간사전청약·신혼희망타운 포함) |
| 2 | `/ApplyhomeInfoDetailSvc/v1/getUrbtyOfctlLttotPblancDetail` | 오피스텔/도시형/민간임대/생활숙박시설 상세 |
| 3 | `/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail` | APT 잔여세대(무순위·불법재공급) 상세 |
| 4 | `/ApplyhomeInfoDetailSvc/v1/getPblPvtRentLttotPblancDetail` | ⭐ 공공지원 민간임대 상세 |
| 5 | `/ApplyhomeInfoDetailSvc/v1/getOPTLttotPblancDetail` | 임의공급 상세 |
| 6~10 | `*Mdl` 변형 | 위 5개의 "주택형별 상세" 변형 (모집공고 단위가 아닌 평형 단위) |

## 공통 요청 파라미터 (전 operation)
- `serviceKey` (필수) — 인증키
- `page` (옵션) — 1부터 시작
- `perPage` (옵션) — 페이지 사이즈 (보통 max 1000)
- `returnType` (옵션) — `JSON` (기본) | `XML`

## 핵심 검색 조건 (operation 1, 4 기준)
**필터는 모두 `cond[FIELD::OP]=value` 형태**:
- `cond[HOUSE_MANAGE_NO::EQ]` — 주택관리번호 (기본키)
- `cond[PBLANC_NO::EQ]` — 공고번호
- `cond[HOUSE_NM::LIKE]` — 주택명 부분일치
- `cond[HOUSE_SECD::EQ]` — APT op: `01`(APT) `09`(민간사전청약) `10`(신혼희망타운). 임대 op: `03`(공공지원민간임대), 잔여세대 op: `04`(무순위) `06`(불법재공급)
- `cond[HOUSE_DTL_SECD::EQ]` — `01`(민영) `03`(국민)
- `cond[SUBSCRPT_AREA_CODE::EQ]` — 공급지역코드 (예: 서울=`100`, 경기=`410` 등 — 정확한 코드는 첫 호출 후 응답에서 확인)
- `cond[HSSPLY_ADRES::LIKE]` — 공급위치 부분일치 (예: `강동구`)
- `cond[RCRIT_PBLANC_DE::GTE]` / `LTE` / `GT` / `LT` — 모집공고일 범위 (`YYYY-MM-DD`)

## 응답 핵심 필드 (operation 1, 49개 중 핵심)
| 필드 | 설명 | Announcement 매핑 |
|---|---|---|
| `HOUSE_MANAGE_NO` + `PBLANC_NO` | 복합키 | `id` (해시) |
| `HOUSE_NM` | 주택명 | `title` |
| `HOUSE_SECD_NM` / `HOUSE_DTL_SECD_NM` | 주택구분/상세 (민영/국민) | `supplyType` |
| `SUBSCRPT_AREA_CODE_NM` | 공급지역명 | `region.province` |
| `HSSPLY_ADRES` | 공급위치 (full address) | `region.fullAddress` |
| `TOT_SUPLY_HSHLDCO` | 공급규모 | `units` |
| `RCRIT_PBLANC_DE` | 모집공고일 | `schedule.announcedAt` |
| `RCEPT_BGNDE` / `RCEPT_ENDDE` | 청약접수 시작·종료 | `schedule.applyStartAt/EndAt` |
| `SPSPLY_RCEPT_BGNDE/ENDDE` | 특별공급 접수 시작·종료 | (특공 분기 시 사용) |
| `GNRL_RNK1_CRSPAREA_RCPTDE/ENDDE` | 1순위 **해당지역** 접수 | 사용자가 서울 거주 → 서울 청약 시 |
| `GNRL_RNK1_ETC_GG_RCPTDE/ENDDE` | 1순위 **경기지역** 접수 | 경기 청약 시 — 본인 = 기타지역(후순위) |
| `GNRL_RNK1_ETC_AREA_RCPTDE/ENDDE` | 1순위 **기타지역** 접수 | 본인이 경기·인천 청약 시 적용되는 일정 |

## 본 프로젝트 호출 권장 (사용자 = 서울 거주, 청년·생애최초·일반 추첨 타깃)

```bash
# 매일 호출: APT 상세 — 모집공고일 = 최근 60일, 서울+경기 만 (지역코드는 검증 필요)
curl -G "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail" \
  --data-urlencode "serviceKey=${DATA_GO_KR_KEY}" \
  --data-urlencode "page=1" \
  --data-urlencode "perPage=200" \
  --data-urlencode "cond[RCRIT_PBLANC_DE::GTE]=2026-03-09" \
  --data-urlencode "cond[HSSPLY_ADRES::LIKE]=서울"

# 매일 호출: 공공지원민간임대 (op 4) — 청년 매입임대 카테고리에 잡힐 수 있음
curl -G "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getPblPvtRentLttotPblancDetail" \
  --data-urlencode "serviceKey=${DATA_GO_KR_KEY}" \
  --data-urlencode "cond[RCRIT_PBLANC_DE::GTE]=20260309"
```

> 모집공고일 포맷이 op 별로 다름: APT 는 `YYYY-MM-DD`, 공공지원민간임대는 `YYYYMMDD` — probe 단계에서 확인.

## 미해결 / probe 시 검증할 점
- [ ] `SUBSCRPT_AREA_CODE` 의 실제 코드값 (서울/경기/인천) — 첫 응답으로 확인 후 매핑 표 작성.
- [ ] `perPage` 의 실제 max 값 (보통 1000).
- [ ] 응답 wrapper 형태 (`data` 배열 vs 다른 키) — odcloud 표준은 `{currentCount, data, matchCount, page, perPage, totalCount}`.
- [ ] 공공지원민간임대 의 청년/신혼 구분 필드 — `cond[SPSPLY_KND_CODE::EQ]=SY` 가 op 4 에선 동작 안 할 수 있음 (op 4 는 15098905 의 경쟁률 op 와 필드가 다를 수 있음).
