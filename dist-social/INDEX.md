# SNS 초기 유입 배포 허브 (`dist-social/`)

총 **11편** (수익형 **8편** · 일반 정보 **3편**)

> 각 문서는 **텔레그램 / X(트위터) / 스레드·인스타 / 네이버 블로그·카페·브런치** 4개 채널별로 바로 복사·붙여넣기 할 수 있는 평문 요약본을 포함합니다.

## 게시 전 필수 체크리스트

- [ ] **쿠팡 파트너스 채널 등록**: 쿠팡 파트너스 글을 올릴 **실제 SNS/블로그/채널 URL**을 쿠팡 파트너스 마이페이지에 먼저 등록했는지 확인
- [ ] **제휴 고지 유지**: 수익형 글의 `[제휴 링크 포함]`, `#광고`, 쿠팡 공식 문구를 삭제하지 않고 그대로 게시
- [ ] **과장 문구 금지**: 본문에 개인 체험을 꾸며내는 문장("직접 써보니" 등)을 임의로 덧붙이지 않기
- [ ] **링크 동작 확인**: 원문 URL 클릭 시 200 응답 및 제휴 카드 표시 확인

## 추천 초기 배포 순서 (수익형 2 : 정보형 1 교차 편성)

| 일정 | 요약본 파일 | 카테고리 | 구분 | 라이브 글 |
| --- | --- | --- | --- | --- |
| Day 1 | [노트북용 USB-C 멀티허브 비교: Anker 8-in-1 vs 코드웨이 12-in-1](./anker-8in1-vs-codeway-12in1-hub.md) | `desk-gear` | 쿠팡 파트너스 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/anker-8in1-vs-codeway-12in1-hub/) |
| Day 2 | [재택·사무용 무선 키보드 비교: Keychron Q1 vs Logitech MX Keys S](./keychron-q1-vs-mx-keys-s.md) | `desk-gear` | 쿠팡 파트너스 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/keychron-q1-vs-mx-keys-s/) |
| Day 3 | [AI 코딩 에디터 비교: Cursor vs VS Code 작업 흐름 정리](./cursor-vs-vscode-workflow.md) | `ai-tools` | 일반 정보 (유입·신뢰용) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/cursor-vs-vscode-workflow/) |
| Day 4 | [로지텍 MX Keys S vs 키크론 Q1 기계식 키보드 비교](./logitech-mx-keys-s-vs-keychron-q1.md) | `desk-gear` | 쿠팡 파트너스 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/logitech-mx-keys-s-vs-keychron-q1/) |
| Day 5 | [업무용 무선 마우스 비교: Logitech MX Master 3S vs Lift 버티컬](./logitech-mx-master-3s-vs-lift.md) | `desk-gear` | 쿠팡 파트너스 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/logitech-mx-master-3s-vs-lift/) |
| Day 6 | [무료 정적 사이트 배포 비교: GitHub Pages vs Cloudflare Pages](./github-pages-vs-cloudflare-pages.md) | `workflow` | 일반 정보 (유입·신뢰용) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/github-pages-vs-cloudflare-pages/) |
| Day 7 | [Make 활용 이메일 및 슬랙 자동화 실전 가이드](./make-automation-email-slack-workflow.md) | `workflow` | SaaS 제휴 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/make-automation-email-slack-workflow/) |
| Day 8 | [Make 업무 자동화 입문 가이드: 비개발자 첫 시나리오 설계 5단계](./make-automation-starter-guide.md) | `workflow` | SaaS 제휴 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/make-automation-starter-guide/) |
| Day 9 | [AI 노트·지식관리 툴 비교: Notion vs Obsidian 선택 기준](./notion-vs-obsidian-guide.md) | `productivity` | 일반 정보 (유입·신뢰용) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/notion-vs-obsidian-guide/) |
| Day 10 | [업무 자동화 툴 비교: n8n vs Zapier vs Make 선택 기준](./n8n-vs-zapier-vs-make.md) | `workflow` | SaaS 제휴 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/n8n-vs-zapier-vs-make/) |
| Day 11 | [재택근무 데스크 셋업 체크리스트: 키보드·마우스·USB-C 허브 조합 기준](./remote-desk-setup-checklist.md) | `desk-gear` | 쿠팡 파트너스 (수익형) | [원문](https://nicomuco.github.io/ai-desk-pipeline/posts/remote-desk-setup-checklist/) |

## 갱신 명령어

```bash
npm run pipe -- share --all
```
