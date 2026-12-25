# Command History

### [2026-12-25 15:35:00] 개발 런타임 버전 확인
- **Command**: `node -v; npm -v; python --version; git --version; gh --version`
- **Status**: Partial (gh 미설치)
- **Output/Note**: `Node v26.13.0`, `npm 11.20.0`, `Python 3.12.10`, `git 2.38.0.windows.1` 확인. `gh` CLI 미설치로 표준 `git push` 기반 배포 설계 채택.

### [2026-12-25 15:53:45] 의존성 설치
- **Command**: `npm --prefix C:\Users\koko2021\.gemini\antigravity\scratch\ai-desk-pipeline install`
- **Status**: Success
- **Output/Note**: 344개 패키지 설치 완료 (`astro`, `tsx`, `yaml`, `zod`, `fast-xml-parser`, `gray-matter`, `@google/genai` 등).

### [2026-12-25 16:01:30] 전체 테스트 · 타입 체크 · Astro 빌드 검증
- **Command**: `npm test; npx tsc --noEmit; npm run build; npm run pipe -- publish --dry-run`
- **Status**: Success
- **Output/Note**: 테스트 26/26 통과(샌드박스 외부에서 Git bare remote push 테스트 포함), `tsc --noEmit` 오류 0건, Astro 정적 빌드 9페이지 + `sitemap-index.xml` + `rss.xml` 생성 완료. `share.ts`의 요약본 `{{link:...}}` 토큰 평문 치환 및 `publish.ts`의 `node_modules/astro/astro.js` 경로 + `ASTRO_TELEMETRY_DISABLED=1` 수정 완료.

### [2026-12-25 16:16:10] 최종 코드 리뷰 지적 사항 8건 수정 및 전체 검증
- **Command**: `npm test; npx tsc --noEmit; npm run pipe -- check --target all; npm run build`
- **Status**: Success
- **Output/Note**: 31/31 테스트 통과, 타입 오류 0건, 정적 빌드 9페이지 + `rss.xml`(`base` 경로 반영) + `sitemap-index.xml` 정상 생성. `gray-matter` 전역 캐시 버그 제거(`yaml` 직접 파싱으로 교체) 포함.

### [2026-12-25 18:18:00] site.yaml 배포 URL 반영 및 재빌드
- **Command**: `npm run pipe -- share --all; npm run pipe -- check --target all; npm run build`
- **Status**: Success
- **Output/Note**: `siteUrl: "https://nicomuco.github.io"`, `base: ""` 적용 후 `dist-social/` 3건 및 `dist/` 9페이지(`rss.xml`, `sitemap-index.xml`) 재빌드 검증 완료.

### [2026-12-25 18:21:05] site.yaml 하위 경로(/ai-desk-pipeline) 설정 및 재빌드
- **Command**: `npm run pipe -- share --all; npm run pipe -- check --target all; npm run build`
- **Status**: Success
- **Output/Note**: `siteUrl: "https://nicomuco.github.io"`, `base: "/ai-desk-pipeline"` 적용 및 `dist-social/` 3건·`dist/` 9페이지 재빌드 검증 완료.

### [2026-12-25 22:35:00] 검색엔진 등록(Google · Naver) 완료
- **Command**: ego-browser (`ai-desk-search-setup`)
- **Status**: Success
- **Output/Note**:
  - Google Search Console: `https://nicomuco.github.io/ai-desk-pipeline/` 소유권 확인 및 `sitemap-index.xml` 제출 완료 (`googleb16a7f0bccd9e947.html`).
  - GitHub `nicomuco/nicomuco.github.io`: `naver8d0d943f07038071769243da0cc28bab.html` 및 `.nojekyll` 추가, Pages 소스를 `Deploy from a branch (main / root)`로 전환해 HTTP 200 배포 확인.
  - 네이버 서치어드바이저: `https://nicomuco.github.io` 소유확인 완료, 사이트맵(`/ai-desk-pipeline/sitemap-index.xml`, `26.12.25 22:27:50`) 및 RSS(`https://nicomuco.github.io/ai-desk-pipeline/rss.xml`, `26.12.25 22:34:34`) 제출 완료.

### [2026-12-25 22:36:40] 자동화 워크플로우 글 2편 추가 및 빌드 검증
- **Command**: `npm run pipe -- links add ...; npm run pipe -- draft ...; npm run pipe -- approve ...; npm run pipe -- check --target all; npm run build`
- **Status**: Success
- **Output/Note**: `n8n-vs-zapier-vs-make`, `github-pages-vs-cloudflare-pages` 승인·요약본 생성·전체 검사 통과·11페이지 빌드 완료. `collect --limit 5 --dry-run` 라이브 RSS 수집도 정상 동작 확인(OpenAI/GitHub 피드에서 5건 추출).

### [2026-12-25 22:49:20] 쿠팡 파트너스 실링크 2건 활성화 및 자동 고지 전환
- **Command**: `npm run pipe -- share --all; npm run pipe -- check --target all; npm run build`
- **Status**: Success
- **Output/Note**: `keychron-q1`(`https://link.coupang.com/a/jLVstNfY7g`), `logitech-mx-keys`(`https://link.coupang.com/a/jLVzBllmHA`) `status: active` 전환. `keychron-q1-vs-mx-keys-s` 포스트 상단 제휴 고지 배너·쿠팡 공식 문구·`rel="sponsored noopener noreferrer"`·하단 제휴 카드·`dist-social/` `#광고` 표기 자동 반영 완료.

### [2026-12-25 22:52:20] 쿠팡 장비 비교 글 2편(마우스 · USB-C 허브) 및 실링크 4건 추가
- **Command**: `ego-browser (ai-desk-coupang-gear-2); npm run pipe -- links add ...; npm run pipe -- draft ...; npm run pipe -- approve ...; npm run build`
- **Status**: Success
- **Output/Note**: `logitech-mx-master-3s-vs-lift`, `anker-8in1-vs-codeway-12in1-hub` 승인 완료 (광고표기=true, 쿠팡 공식 문구 자동 반영). 정적 빌드 총 13페이지, `check --target all` 통과.

### [2026-12-25 22:58:20] 쿠팡 파트너스 최종 승인용 활동 스크린샷 등록 완료
- **Command**: ego-browser (`ai-desk-coupang-proof`)
- **Status**: Success
- **Output/Note**: 최신 라이브 페이지(`https://nicomuco.github.io/ai-desk-pipeline/posts/keychron-q1-vs-mx-keys-s/`) 전체 캡처(`coupang-proof-v2.png`, 쿠팡 공식 문구 배너·제휴 링크 카드 포함)를 쿠팡 파트너스 **내 정보 관리**에 업로드하고 **`내 정보 변경 완료`** 확인.

### [2026-12-25 23:00:30] 로컬 Antigravity CLI 작업 디렉터리 이관
- **Command**: `robocopy ... "D:\AI-project\EGO_works\자동수익활동\ai-desk-pipeline" /E`
- **Status**: Success
- **Output/Note**: 전체 저장소(`.git`, `docs`, `src`, `cli`, `data`, `dist-social`, `public`, `node_modules`, `command_history.md`) 및 세션 로그·증빙 캡처(`session_logs\`) 이관 완료.

### [2026-12-25 23:04:40] 인수인계 상태 및 Git 원격 동기화 확인
- **Command**: `git status -sb; git log -n 5 --oneline; git remote -v; git show --stat 1219dbe; git ls-remote origin refs/heads/main`
- **Status**: Success
- **Output/Note**: `origin/main`은 `46a052b`(마우스·USB-C 허브 글 2편 + 쿠팡 실링크 4건)까지 반영 완료. 로컬 `main`은 `1219dbe`(문서 커밋) 1건 ahead 상태. `dist-social/` 요약본 7건 존재 확인.

### [2026-12-25 23:33:55] Make SaaS 제휴 링크 활성화 및 검증
- **Command**: `npm run pipe -- share --all; npm run pipe -- check --target all; npm run build; npm test`
- **Status**: Success
- **Output/Note**: Make 가입 및 Wise 계정(`j12col@gmail.com`) 생성 후 발급된 제휴 링크(`https://www.make.com/en/register?pc=nicomuco`)를 `data/links.yaml`의 `make-official`에 `status: active`로 반영. `n8n-vs-zapier-vs-make` 포스트 상단 제휴 고지 배너·`rel="sponsored noopener noreferrer"`·하단 제휴 카드·`dist-social/` `[제휴 링크 포함]` 및 `#광고` 자동 전환 확인. 13페이지 빌드 및 테스트 31/31 통과.

### [2026-12-25 23:40:20] 수익형 글 2편 추가(Make 입문 · 재택 데스크 셋업) 및 Push
- **Command**: `npm run pipe -- approve --slug make-automation-starter-guide; npm run pipe -- approve --slug remote-desk-setup-checklist; npm run pipe -- check --target all; npm run build; npm test; git push origin main`
- **Status**: Success
- **Output/Note**: `make-automation-starter-guide`(Make 제휴 링크 포함, 광고표기=true), `remote-desk-setup-checklist`(쿠팡 실링크 6건 조합, 광고표기=true) 승인 및 `dist-social/` 요약본 생성. 정적 빌드 15페이지, 품질 검사 통과, 테스트 31/31 통과. (`.gitconfig` 빈 `credential.helper` 정리 후 터미널 Push 정상화 완료.)

### [2026-12-25 23:54:55] Wise USD 수취 계좌 발급 완료
- **Command**: ego-browser (`make-affiliate-signup`)
- **Status**: Success
- **Output/Note**: `j12col@gmail.com` Wise 계정 프로필·이메일 검색 허용·세무 거주지 확인 완료 및 `USD account details` (ACH/Wire Routing · Account · Swift `TRWIUS35XXX`, 민감번호 미기록) 발급 완료. 브라우저 작업 공간 정상 종료.

### [2026-12-25 23:57:30] dist-social 4채널 확장 및 배포 인덱스 생성
- **Command**: `npm run pipe -- share --all; npx tsc --noEmit; npm run pipe -- check --target all; npm test; git push origin main`
- **Status**: Success
- **Output/Note**: `cli/commands/share.ts`를 텔레그램·X/스레드·스레드/인스타 캡션·네이버 블로그/카페/브런치 4채널 + 마크다운 평문 정리 + 해시태그 + 전 채널 쿠팡 공식 문구 + `dist-social/INDEX.md`(수익형 2:정보형 1 교차 배포표) 자동 생성으로 확장. 9편 재생성, 타입 오류 0건, 테스트 31/31 통과.

### [2026-12-26 00:04:40] 텔레그램 자동 게시 봇 파이프라인 추가 및 Push
- **Command**: `npm run pipe -- post-telegram --status; npm run pipe -- post-telegram --dry-run; npx tsc --noEmit; npm test; git push origin main`
- **Status**: Success
- **Output/Note**: `cli/commands/post-telegram.ts`, `data/social-posted.yaml`, `.github/workflows/social-telegram.yml`(매일 09:00 KST, Secrets 미등록 시 안전 스킵, `[skip ci]` 자동 기록 커밋), `tests/social-telegram.test.ts` 추가. 타입 오류 0건, 테스트 34/34 통과.

### [2026-12-26 00:33:30] 텔레그램 공개 채널 · 봇 연동 및 첫 자동 게시 성공
- **Command**: GitHub Actions `Auto Post to Telegram #1` (`actions/runs/51807686537`) + `git pull origin main`
- **Status**: Success
- **Output/Note**: 공개 채널 `AI 데스크랩`(`https://t.me/aidesklab_kr`), 봇 `@aidesklab_kr_bot`, GitHub Secrets(`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) 등록 후 첫 자동 게시 성공 (`anker-8in1-vs-codeway-12in1-hub`, `message_id: 5`, 자동 커밋 `c9167f6`).

### [2026-12-26 00:36:00] 텔레그램 Bot Token 재발급 및 GitHub Secret 교체 완료
- **Command**: 사용자 직접 수행 (`BotFather` `/revoke` → GitHub Actions Secret `TELEGRAM_BOT_TOKEN` Update)
- **Status**: Success
- **Output/Note**: 기존 노출 토큰 무효화(`Your token was replaced with a new one.`) 및 새 토큰 교체 완료. *(Secrets 변경 이력은 Git 커밋에 남지 않으며 GitHub Settings의 `Updated` 시각에만 표시됨.)*

### [2026-12-26 00:42:09] 쿠팡 파트너스 텔레그램 채널 URL 등록
- **Command**: ego-browser (`coupang-channel-register`)
- **Status**: Success
- **Output/Note**: 본인인증 완료 후 내 정보 관리 웹사이트 목록에 `https://t.me/aidesklab_kr` 추가 (`https://nicomuco.github.io/ai-desk-pipeline/` + `https://t.me/aidesklab_kr` 2건 확인) 및 `저장` 클릭, 작업 공간 종료. *(저장 후 확인 모달 텍스트가 비어 반환되어 추후 재접속 시 반영 여부 1회 확인 권장.)*

### [2026-12-26 00:50:50] 주간 3편 배치 명령어 · ASCII 배치 파일 · 루틴 가이드 추가
- **Command**: `npm run pipe -- weekly --dry-run; npx tsc --noEmit; npm test; git push origin main`
- **Status**: Success
- **Output/Note**: `cli/commands/weekly.ts`, `package.json` (`npm run weekly`), `run-weekly-batch.bat`, `run-publish-approved.bat`(순수 ASCII + CRLF, nonAscii=0, bareLf=False, hasChcp=False 검증), `WEEKLY_ROUTINE.md`, `tests/weekly.test.ts` 추가. 타입 오류 0건, 테스트 37/37 통과.

### [2026-12-26 00:53:05] 정기 스케줄(/schedule) 등록
- **Command**: `schedule (CronExpression: "0 10 * * 1,4", IsDaemon: true)`
- **Status**: Success
- **Output/Note**: 매주 월·목 오전 10:00 (KST) `git pull` → 텔레그램 대기열·링크 점검 → 수익형 글 3편 작성·검증·승인 → `share --all`·`check`·`build`·`test` → 커밋·Push 자동 루틴 등록 완료.

### [2026-12-26 00:55:20] 정기 스케줄 시간 변경 (짝수일 오후 1시)
- **Command**: `manage_task kill (task-653); schedule (CronExpression: "0 13 2-30/2 * *", IsDaemon: true)`
- **Status**: Success
- **Output/Note**: 기존 `0 10 * * 1,4` 취소 후 매월 짝수일(2,4,6,...,30일) 오후 1:00 (KST) 자동 실행 스케줄(`task-662`)로 교체 완료.

### [2026-12-26 00:56:45] 스케줄 한 줄 로그 파일 생성 및 스케줄 연동
- **Command**: `write_file schedule_history.log; manage_task kill (task-662); schedule (CronExpression: "0 13 2-30/2 * *", IsDaemon: true)`
- **Status**: Success
- **Output/Note**: `D:\AI-project\EGO_works\자동수익활동\schedule_history.log` 생성 및 짝수일 오후 1:00 스케줄(`task-670`) 실행 결과 1줄 자동 Append 규칙 추가 완료.

### [2026-12-26 01:03:00] 자동 OG 대표 카드 · 상단 Quick CTA · 텔레그램 사진+HTML+인라인 버튼 구축
- **Command**: `npm install @resvg/resvg-js; npm run build; npm run pipe -- post-telegram --dry-run; npx tsc --noEmit; npm test; git push origin main`
- **Status**: Success
- **Output/Note**: `cli/commands/og.ts` + `NanumGothic` OFL 폰트로 포스트별 1200x630 PNG 9장 자동 생성(`prebuild` 연결), `BaseLayout`/`PostLayout`/`index.astro` OG 메타·대표 이미지·상단 Quick CTA·홈 썸네일 반영, `post-telegram.ts`를 `sendPhoto` + `parse_mode: HTML` + 인라인 CTA 버튼으로 업그레이드. 이미지 3종 시각 검증 통과, 타입 오류 0건, 테스트 38/38 통과.
