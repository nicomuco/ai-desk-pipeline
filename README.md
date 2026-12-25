# AI 데스크랩 (`ai-desk-pipeline`)

국내(한국어) **AI·업무 생산성 툴 & 작업 환경 비교** 정적 큐레이션 사이트와 단일 TypeScript CLI 파이프라인입니다.
유지비 0원(GitHub Pages + GitHub Actions)과 무과금 하이브리드 초안 모드를 기본으로 동작합니다.

## 빠른 시작

```powershell
npm install
npm test
npm run dev
```

## CLI 워크플로우

```powershell
# 1) 공식 RSS/Atom 피드에서 글감 수집 (중복 제거)
npm run pipe -- collect --limit 5

# 2) 제휴/공식 링크 레지스트리 조회·추가·상태 점검
npm run pipe -- links list
npm run pipe -- links check

# 3) 프롬프트 번들 + 초안 골격 생성 (기본 무과금 hybrid)
npm run pipe -- draft --topic <topic-id>
# 선택: GEMINI_API_KEY 설정 후 API 무인 모드 사용
# npm run pipe -- draft --topic <topic-id> --provider gemini

# 4) 품질·고지문·링크 토큰·금지어 검증
npm run pipe -- check --target all

# 5) 초안 승인 → src/content/posts/ 이동 + dist-social/ 요약본 생성
npm run pipe -- approve --slug <slug>

# 6) SNS/텔레그램 공유 요약본 일괄 재생성 (제휴 링크 활성화 후 실행)
npm run pipe -- share --all

# 7) 검증·정적 빌드·선별 스테이징(drafts/prompts 제외) 후 origin push
npm run pipe -- publish --dry-run
npm run pipe -- publish --message "publish: new comparison post"
```

## 제휴 링크 활성화 (나중에 수익 연결하기)

1. 초기에는 `data/links.yaml`에 `status: pending_affiliate`로 공식 URL을 등록해 글을 먼저 쌓습니다.
2. 제휴 승인(SaaS 프로그램, 쿠팡 파트너스 최종 승인 등) 후 해당 항목의 `affiliate_url`을 입력하고 `status: active`로 바꿉니다.
   - 참고: 쿠팡 파트너스 API는 누적 판매액 15만 원 달성(최종 승인) 이후에만 발급 가능합니다.
3. 다음 명령으로 공유 요약본 광고 표기(`#광고`, `[제휴 링크 포함]`)와 사이트 고지 배너/제휴 링크(`rel="sponsored"`)를 일괄 전환합니다:
   ```powershell
   npm run pipe -- share --all
   npm run pipe -- check --target posts
   npm run build
   ```

## GitHub Pages 배포 설정

1. `config/site.yaml`의 `siteUrl`과 `base`를 본인 GitHub Pages 주소에 맞게 수정합니다.
2. GitHub 저장소 생성 후 `git remote add origin <repo-url>` 연결.
3. 저장소 Settings → Pages → Source를 **GitHub Actions**로 선택.
4. `main` 브랜치에 push(또는 `npm run pipe -- publish`)하면 `.github/workflows/deploy.yml`이 테스트·검증·빌드 후 자동 배포합니다.
