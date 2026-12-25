# AI·업무 생산성 툴 & 작업 환경 비교 파이프라인 설계서

- **작성일**: 2026-12-25
- **프로젝트명(가칭)**: `ai-desk-pipeline`
- **상태**: 사용자 승인 완료 (구현 계획 작성 단계)
- **대상 디렉터리**: `C:\Users\koko2021\.gemini\antigravity\scratch\ai-desk-pipeline`

---

## 1. 의도 및 배경 (Intent & Why)

- **목적**: CLI로 제작·운영을 고자동화하여 1개월 안에 첫 가동·검증을 마치고, 장기적으로 검색 유입과 제휴 수익이 누적되는 1호 수익형 자산을 구축한다.
- **핵심 문제**:
  - 무검수 대량 자동 포스팅은 플랫폼 스팸/저품질 필터 제재 위험이 크다.
  - 국내 주요 블로그 플랫폼(티스토리 Open API 2024년 종료, 네이버 블로그 공식 포스팅 API 부재)은 안정적인 CLI 자동 발행이 어렵다.
  - 쿠팡 파트너스 API는 누적 판매액 15만 원 달성(최종 승인) 이전에는 발급되지 않는다.
- **해결 방향**: 외부 플랫폼 API 폐지나 계정 제재 위험이 없는 **Git 기반 정적 큐레이션 사이트(GitHub Pages)**를 직접 소유하고, `수집 → 초안(하이브리드) → 품질 검증 → 승인 → 빌드/배포 → 공유 요약`을 단일 CLI로 자동화한다.

---

## 2. 목표 · 비목표 · 금지사항

### 목표 (Goals)
1. **국내(한국어) AI/업무 생산성 툴 & 작업 환경 비교** 정적 큐레이션 사이트 구축 (유지비 0원).
2. **6단계 단일 Node.js/TypeScript CLI 파이프라인** 구현 (`collect`, `links`, `draft`, `check`, `approve`, `publish`, `share`).
3. **무과금 하이브리드 초안 생성 모드** 기본 제공 (API 키 없이 프롬프트 번들 생성 → 에이전트/수동 작성 투입), 추후 `GEMINI_API_KEY` 설정만으로 API 무인 모드로 전환 가능한 어댑터 인터페이스 포함.
4. **제휴 링크 중앙 레지스트리(`data/links.yaml`)** 및 **공정위/제휴 고지문 자동 삽입·강제 검증**.
5. **GitHub Actions → GitHub Pages 무료 자동 배포** 및 글별 텔레그램/X/스레드 공유용 요약본 생성.

### 비목표 (Non-Goals — MVP 제외)
- 쿠팡 파트너스 API 실시간 연동 (최종 승인 기준 충족 후 어댑터 교체 예정).
- 텔레그램/X/스레드 자동 발행 API 연동 (MVP는 요약 마크다운 파일 출력까지).
- 애드센스 및 자체 디지털 에셋 결제 스토어 통합 (추후 확장 가능 구조만 유지).
- 별도 백엔드 서버, 데이터베이스, 웹 관리자 CMS 구축.

### 금지사항 (Anti-Goals)
- 제휴 링크가 포함되었음에도 공정위/제휴 고지문이 누락된 채 발행되는 글.
- 거짓 1인칭 체험담(“직접 써보니…” 등 근거 없는 사용 후기)이나 과장·수익 보장 표현.
- `robots.txt` 무시, 로그인 필요 페이지 스크래핑, CAPTCHA 우회 등 약관 위반 수집.
- 미검증/만료/존재하지 않는 제휴 링크 ID가 포함된 프로덕션 빌드.
- `.env` 및 API 키의 Git 커밋.

---

## 3. 환경 및 제약 (Constraints)

- **OS**: Windows (PowerShell 5.1; 향후 `.bat`/`.cmd` 래퍼 작성 시 순수 ASCII + CRLF 필수).
- **사전 확인된 런타임**: `Node.js v26.13.0`, `npm 11.20.0`, `Git 2.38.0` (`gh` CLI 미설치 → 표준 `git push` 기반 배포).
- **운영 비용 목표**: 0원 (GitHub Free + GitHub Pages + GitHub Actions, 기본 무과금 하이브리드 모드).
- **제휴 API 제약**:
  - 쿠팡 파트너스 API는 최종 승인(누적 판매액 15만 원 이상) 이후에만 발급 가능하며 상품 검색 호출 제한(시간당 10회 등)이 존재.
  - 따라서 초기에는 수동 생성 링크를 `data/links.yaml`에 등록하고, 승인 전에도 글을 쌓을 수 있도록 `pending_affiliate` 상태(`official_url`로 대체 렌더링)를 지원한다.

---

## 4. 검토한 접근법 (Approaches)

### 사이트·발행 방식
| 안 | 방식 | 장점 | 단점 | 선택 |
|---|---|---|---|---|
| **A안** | **정적 큐레이션 사이트 (Astro + GitHub Pages)** | 유지비 0원, API 폐지/제재 위험 없음, Git 영구 자산 누적, 추후 디지털 에셋 확장 용이 | 초기 검색 유입까지 시간 필요(SNS 요약 출력으로 보완) | **채택** |
| B안 | 워드프레스 REST API | 플러그인·관리자 검수 편의성 | 월 호스팅 비용, 서버/보안 유지보수 필요 | 제외 |
| C안 | 텔레그램/뉴스레터/SNS 전용 | 초기 노출·클릭 반응 빠름 | 검색 자산으로 누적되지 않고 알고리즘 의존도 큼 | 제외(요약 출력만 흡수) |

### 초안 생성 엔진
- **API 완전 자동 모드**: 초기부터 API 키 발급 및 한도/비용 관리가 필요.
- **무과금 하이브리드 모드 + 선택형 `GEMINI_API_KEY` 어댑터 (채택)**: 기본 비용 0원으로 즉시 운영하면서, 추후 환경변수 `GEMINI_API_KEY`만 설정하면 `@google/genai` 기반 API 무인 모드로 바로 전환 가능.

---

## 5. 아키텍처 및 데이터 흐름

```text
[RSS / 공식 피드 / 수동 topics.yaml]
                │
                ▼  collect
        data/topics.yaml (queued)
                │
                ▼  draft (--provider hybrid | gemini)
   content/prompts/<id>.md  +  content/drafts/<slug>.md
   (에이전트/수동 작성 또는 Gemini API로 본문 완성)
                │
                ▼  check / approve
       src/content/posts/<slug>.md (approved)
                │
        ┌───────┴────────────┐
        ▼  share             ▼  publish (check + astro build + git push)
dist-social/<slug>.md   GitHub Actions → GitHub Pages (정적 HTML/SEO/RSS)
```

### 디렉터리 구조
```text
ai-desk-pipeline/
├── config/
│   └── site.yaml                 # 사이트 메타, base path, 고지문 템플릿, 금지어 목록
├── data/
│   ├── sources.yaml              # RSS/Atom 피드 목록 및 기본 카테고리
│   ├── topics.yaml               # 글감 큐 (queued|drafted|approved|published|skipped)
│   └── links.yaml                # 제휴 링크 중앙 레지스트리
├── content/
│   ├── prompts/                  # 하이브리드 모드 프롬프트 번들
│   └── drafts/                   # 검수 전 Markdown 초안
├── dist-social/                  # 텔레그램/X/스레드 공유용 요약본
├── src/
│   ├── content/
│   │   ├── config.ts             # Astro Content Collection 스키마
│   │   └── posts/                # 승인/발행된 Markdown 글
│   ├── components/               # 비교표, 제휴 고지 배너, 제휴 CTA 카드
│   ├── layouts/                  # 기본/포스트 레이아웃 (SEO/OG 태그)
│   └── pages/                    # 홈, 카테고리, 포스트 상세, 소개·제휴 정책
├── cli/
│   ├── index.ts                  # CLI 진입점 (`npm run pipe -- <cmd>`)
│   ├── commands/                 # collect, links, draft, check, approve, share, publish
│   ├── lib/                      # yaml/atomic write, slug, link resolver, checker
│   └── adapters/
│       ├── llm/                  # hybrid.ts, gemini.ts(선택형)
│       └── affiliate/            # manual.ts, coupang.ts(향후 확장 인터페이스)
├── tests/                        # node:test 기반 CLI 단위 테스트
├── .github/workflows/deploy.yml  # push 시 check + build + GitHub Pages 배포
├── astro.config.mjs              # 정적 빌드, 사이트맵, RSS, 링크 치환 플러그인
├── tsconfig.json
└── package.json
```

---

## 6. 핵심 데이터 스키마

### `data/links.yaml`
```yaml
links:
  - id: notion-plus
    name: Notion
    category: saas              # saas | hardware | book | other
    provider: manual            # manual | coupang | partnerstack | impact | amazon
    status: pending_affiliate   # active | paused | pending_affiliate
    affiliate_url: ""           # active일 때 필수
    official_url: "https://www.notion.so/"
    disclosure_type: saas       # none | saas | coupang | general
    price_note: "무료 플랜 있음 / 유료 요금제는 공식 페이지 기준"
    commission_note: ""
    last_checked_at: "2026-12-25"
```

### `data/topics.yaml`
```yaml
topics:
  - id: topic-20261225-001
    status: queued              # queued | drafted | approved | published | skipped
    title: "1인 개발자·직장인을 위한 AI 노트 툴 3종 비교"
    category: ai-tools          # ai-tools | productivity | desk-gear | workflow
    keywords: ["AI 노트", "Notion AI", "업무 자동화"]
    summary: ""                 # RSS 피드가 제공한 짧은 요약문(최대 400자, 본문 크롤링 제외)
    source_urls: []
    link_ids: ["notion-plus"]
    priority: 1
    slug: ""
    created_at: "2026-12-25T15:30:00+09:00"
```

### 포스트 Frontmatter (`src/content/posts/<slug>.md`)
- **포맷**: 표준 Markdown(`.md`) 사용 *(에이전트/수동 작성 오류를 줄이기 위해 `.mdx` 대신 `.md` 채택 — 에이전트 제안)*.
- **필수 필드**: `title`, `description`, `slug`, `pubDate`, `updatedDate`, `category`, `tags`, `sources`, `links`, `status` (`approved | published`)
- **선택 필드**: `disclosure_mode` (`auto | force`, 기본 `auto`)
- **고지문 단일 진실 공급원 (SoT — 에이전트 제안)**:
  - 제휴 고지 여부는 포스트 frontmatter가 아니라 **`data/links.yaml`의 실제 참조 링크 상태(`active` 여부 및 `disclosure_type`)에서 빌드·검사·공유 시점에 자동 파생**한다.
  - 따라서 `pending_affiliate` 상태에서 발행한 글도 추후 `data/links.yaml`만 `active`로 수정하면 CI가 깨지지 않고 고지 배너와 제휴 링크가 일괄 전환된다.
- **링크 토큰 문법 (에이전트 제안)**:
  - 본문에서는 `{{link:<id>}}`(표시 텍스트 = `links.yaml`의 `name`) 또는 `{{link:<id>|커스텀 텍스트}}` 형식을 사용한다. Markdown 링크 구문 `[텍스트]({{link:id}})`는 URL 인코딩 충돌 방지를 위해 금지하며 `check`에서 오류로 안내한다.
  - Astro 빌드(remark 플러그인) 단계에서 `data/links.yaml`과 매핑하여 HTML 링크로 변환한다:
    - `active`: `affiliate_url` 사용 + `rel="sponsored noopener noreferrer" target="_blank"` 자동 부여
    - `pending_affiliate`: `official_url` 사용 + `rel="noopener noreferrer" target="_blank"` 부여 (추후 제휴 승인 시 `links.yaml`만 수정하면 일괄 전환)
    - `paused`: 빌드 전 `check` 단계에서 오류로 차단
- **비교표 · 제휴 CTA 카드 · 고지문 자동 렌더링 (에이전트 제안)**:
  - **비교표**: 본문 내 표준 Markdown 표(`| ... |`)를 반응형 래퍼 CSS로 스타일링.
  - **제휴 CTA 카드**: 포스트 레이아웃이 frontmatter `links` 배열을 읽어 글 하단에 "관련 툴·장비 공식/제휴 링크" 카드 영역을 자동 렌더링.
  - **고지문 배너**: 글이 참조한 `links` 중 `active` 제휴 링크가 1개 이상 포함되거나 `disclosure_mode: force`인 경우 상단에 공통 제휴 고지 배너 자동 노출. `disclosure_type: coupang`인 `active` 링크가 포함되면 공식 문구(*“이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.”*) 자동 포함.

---

## 7. CLI 커맨드 명세

실행 형식: `npm run pipe -- <command> [options]`

1. **`collect [--dry-run] [--limit N]`**
   - `data/sources.yaml`의 RSS/Atom 피드 조회 (피드별 타임아웃·오류 격리).
   - URL 및 정규화 제목 기준으로 기존 `topics.yaml`과 중복 제거 후, 피드가 제공한 **제목·URL·짧은 요약(`summary`, 최대 400자)**만 `status: queued`로 추가 *(별도 웹페이지 본문 크롤링은 MVP 범위에서 제외 — 에이전트 제안)*.
   - `data/topics.yaml`에 수동으로 추가한 글감도 동일하게 처리.
2. **`links list | add | check`**
   - `list`: 카테고리/상태별 제휴 링크 현황 출력.
   - `add`: 필수 플래그(`--id`, `--name`, `--category`, `--official-url` 등) 검증 후 등록.
   - `check`: 등록된 URL의 HTTP 상태 점검(HEAD 요청, 실패 시 GET fallback) 및 리다이렉트·404·타임아웃 리포트 출력.
3. **`draft --topic <id> [--provider hybrid|gemini] [--slug <slug>]`**
   - 기본 `hybrid`: `content/prompts/<topic-id>.md` 번들(제목·키워드·RSS 요약·출처 URL·비교 항목 템플릿·허용 `link_ids`·공정위/금지어 규칙)과 `content/drafts/<slug>.md` 골격 파일 생성. 토픽 상태를 `drafted`로 갱신. 실제 세부 사실 확인은 작성자/에이전트가 수행한다 *(에이전트 제안)*.
   - `gemini`: `GEMINI_API_KEY` 환경변수가 존재할 때만 `@google/genai` 공식 SDK를 호출해 제공된 요약·메타 근거로 초안 본문 생성(미확인 사실 단정 금지). 키가 없으면 안내 메시지와 함께 정상 종료(코드 `1`).
4. **`check [--target drafts|posts|all] [--slug <slug>]`**
   - 검증 항목:
     1. 필수 frontmatter 누락 여부 및 날짜/스키마 형식.
     2. `{{link:<id>}}` / `{{link:<id>|텍스트}}` 및 frontmatter `links`가 `data/links.yaml`에 존재하며 `paused` 상태가 아닌지 확인. Markdown 링크 안의 `[텍스트]({{link:...}})` 오용 차단.
     3. `disclosure_mode`가 유효하며, `active` 제휴 링크가 있을 때 고지문 비활성화 우회가 없는지 확인 (`data/links.yaml` SoT 기반 자동 파생).
     4. `config/site.yaml` 금지어/거짓 체험 표현 탐지.
     5. 중복 `slug`, 필수 섹션(핵심 요약, 비교표, 장단점/추천 대상, 출처·확인일) 누락 검사.
   - 통과 시 종료 코드 `0`, 실패 시 오류 목록 출력 후 종료 코드 `1` (CI 재사용).
5. **`approve --slug <slug>`**
   - `check --target drafts --slug <slug>` 통과 시에만 `content/drafts/<slug>.md` → `src/content/posts/<slug>.md` 이동.
   - `topics.yaml` 상태를 `approved`로 변경하고 `share --slug <slug>`를 자동 호출.
6. **`share [--slug <slug> | --all]`**
   - 승인/발행된 글 기준으로 `dist-social/<slug>.md`에 텔레그램/X/스레드 공유용 요약본 생성.
   - `data/links.yaml` 기준 `active` 제휴 링크가 1개 이상 포함되거나 `disclosure_mode: force`일 때만 `[제휴 링크 포함]` / `#광고` 표기를 자동 삽입한다 *(추후 링크가 `active`로 바뀌면 `share --all`로 요약본을 일괄 재생성 — 에이전트 제안)*.
7. **`publish [--dry-run] [--message "..."]`**
   - `check --target posts` + `npm run build` 검증 후 통과 시에만 다음 순서로 실행:
     1. `src/content/posts/`의 `status: approved` 글을 `published`로 갱신하고, 매칭되는 `data/topics.yaml` 항목도 `published`로 전환 *(단, Astro 빌드는 `src/content/posts/` 내 `approved`/`published` 모두 노출 — 에이전트 제안)*.
     2. **선별 스테이징** (`src/content/posts/`, `data/topics.yaml`, `data/links.yaml`, `dist-social/` 등 발행 관련 경로만 스테이징; `content/drafts/`, `content/prompts/`는 미검수 작업 보호를 위해 자동 제외 — 에이전트 제안).
     3. 커밋 및 현재 원격(`origin`)으로 `git push`.
   - `--dry-run` 시 상태 전환·스테이징 대상 파일·실행 예정 명령만 출력(파일 미수정).
   - `origin` 원격 미설정 또는 검증 실패 시 즉시 중단하며 강제 푸시(`--force`)는 사용하지 않음.

---

## 8. 오류 처리 및 안전장치

- **Atomic Write**: `topics.yaml`, `links.yaml` 수정 시 임시 파일 작성 후 rename으로 파일 손상 방지.
- **수집 격리**: 특정 RSS 피드 장애·타임아웃이 전체 `collect`를 중단시키지 않음.
- **비밀값 보호**: `.env`, `node_modules/`, `dist/`, `.astro/`를 `.gitignore`에 포함. API 키는 환경변수에서만 로드.
- **발행 안전성**: `check` 실패, Astro 빌드 실패, Git 원격 미설정 시 `publish`가 진행되지 않음.
- **CI 게이트**: `.github/workflows/deploy.yml`에서 `check --target posts` 통과 후에만 GitHub Pages 배포 실행.

---

## 9. 테스트 및 검증 전략

- **단위 테스트 (`node:test`)**:
  - RSS XML 파싱 및 중복 제거 로직.
  - `{{link:<id>}}` 치환 (`active` → `affiliate_url` + `rel="sponsored"`, `pending_affiliate` → `official_url`, `paused`/미등록 ID 오류).
  - `check` 규칙 검증(필수 frontmatter, 고지문 누락, 금지어, 필수 섹션, 중복 slug).
  - `approve` 이동·상태 전이 및 `share` 요약문 생성(`#광고` 표기 포함).
- **통합 / E2E 검증**:
  - 공식 문서 기반 샘플 시드 글 2~3편(초기 `pending_affiliate` 상태)으로 `collect → draft → check → approve → share → astro build` 전체 흐름 실행 확인.
  - 빌드 산출물(`dist/`)에서 비교표, 고지 배너, SEO 메타태그, `sitemap-index.xml`, `rss.xml`, 치환된 링크 속성 확인.

---

## 10. 1개월 운영 로드맵

1. **1주차**: 프로젝트 초기화, CLI·Astro·CI 구현, 샘플 글 3편으로 GitHub Pages 배포.
2. **2주차**: SaaS 제휴(PartnerStack/Impact/개별 프로그램) 및 쿠팡 파트너스 가입, 발급 링크 `data/links.yaml` 등록.
3. **3주차**: 주 2~3회 `collect → draft(하이브리드) → approve → publish` 루틴 운영 및 `dist-social/` 요약본 공유.
4. **4주차**: Search Console·무료 방문 통계 연동, 유입/클릭 반응 카테고리 중심으로 확장 (필요 시 `GEMINI_API_KEY` 무인 모드, 쿠팡 API 어댑터, 디지털 템플릿 섹션 추가).

---

## 11. 구현자 검토 후 반영한 설계 확정 사항 (에이전트 제안 — 수정 가능)

1. **고지문 단일 진실 공급원(SoT)**: `disclosure`는 `data/links.yaml`의 `active` 링크 여부에서 자동 파생한다. `share`의 `[제휴 링크 포함]` / `#광고` 표기도 동일 기준이며, 링크 전환 후 `share --all`로 요약본을 재생성한다.
2. **수집 범위**: `collect`는 RSS 피드의 `title`·`url`·`summary`(최대 400자)만 저장하고 외부 웹페이지 본문 크롤링은 MVP 범위에서 제외한다.
3. **포스트 포맷 및 컴포넌트**: `.md`를 유지하고 `{{link:<id>}}` / `{{link:<id>|텍스트}}` 토큰만 지원한다(Markdown 링크 안 토큰 오용 금지). 비교표는 반응형 Markdown 표, 제휴 CTA 카드는 frontmatter `links`에서 자동 렌더링한다.
4. **`publish` 스테이징 및 상태 전이**: 검증·빌드 성공 시 `approved` → `published` 상태를 갱신하고, 발행 관련 경로(`src/content/posts/`, `data/topics.yaml`, `data/links.yaml`, `dist-social/`)만 선별 스테이징한다(`drafts/`, `prompts/`는 기본 제외).

---

## 12. 구현자에게 위임하는 사항 (Left to the Builder)

- Astro UI 스타일/레이아웃 세부 디자인 (한국어 가독성 중심 미니멀 스타일, 반응형 테이블).
- 경량 유틸리티 패키지 선택 (`yaml`, `zod`, `tsx`, `fast-xml-parser` 또는 `rss-parser`, `@astrojs/sitemap`, `@astrojs/rss` 등).
- 초기 테스트 픽스처 및 공식 문서 기반 샘플 글 2~3건의 세부 주제.
- GitHub Pages `site` / `base` 설정용 기본 플레이스홀더(`config/site.yaml`에서 손쉽게 수정 가능하도록 구성).
