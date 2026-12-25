# 주간 3편 콘텐츠 추가 · 배포 루틴 (`ai-desk-pipeline`)

현재 텔레그램 공개 채널(`@aidesklab_kr`)에는 **매일 오전 09:00 KST**마다 `dist-social/INDEX.md` 순서대로 1편씩 자동 게시됩니다.
대기열이 소진되기 전(**주 1~2회**) 아래 방법 중 편한 방식으로 새 글 3편을 추가하고 배포하세요.

---

## 방법 1. 가장 편한 원클릭 방법 (`agy`에게 복붙 요청)

아래 한 줄을 그대로 복사해 `agy` 채팅에 보내세요:

```text
AI 데스크랩 주간 루틴: 텔레그램 대기열을 확인하고, 새 수익형 글 3편(쿠팡 장비/Make 활용 우선)을 작성·검증·승인·공유본 갱신(share --all) 후 빌드·테스트·publish까지 진행해 줘.
```

*(새 쿠팡 파트너스 링크가 있다면 아래에 URL과 상품명을 함께 붙여주시면 비교 글에 바로 반영됩니다.)*

---

## 방법 2. 배치 파일 더블클릭 / 터미널 명령어

1. **초안 3편 준비 + 대기열 점검**
   - 파일 더블클릭: [`run-weekly-batch.bat`](./run-weekly-batch.bat)
   - 또는 터미널:
     ```powershell
     npm run weekly
     ```
   - 미리보기만 하려면:
     ```powershell
     npm run pipe -- weekly --dry-run
     ```
   - Gemini API 키(`.env`의 `GEMINI_API_KEY`)를 연결해 초안 본문까지 자동 생성하려면:
     ```powershell
     npm run pipe -- weekly --count 3 --provider gemini
     ```

2. **검수 후 승인** (`content/drafts/`의 글 확인 및 보강 후)
   ```powershell
   npm run pipe -- check --target drafts
   npm run pipe -- approve --slug <슬러그>
   ```

3. **요약본 갱신 · 검증 · 빌드 · GitHub 배포**
   - 파일 더블클릭: [`run-publish-approved.bat`](./run-publish-approved.bat)
   - 또는 터미널:
     ```powershell
     npm run pipe -- share --all
     npm run pipe -- publish
     ```
   - Push 완료 즉시:
     - GitHub Pages에 새 글 3편 자동 배포
     - `dist-social/INDEX.md`가 갱신되어 **다음 날 오전 09:00 KST 텔레그램 자동 게시 대기열**에 자동 편입!

---

## 상태 점검 명령어

```powershell
# 텔레그램 게시 완료/대기 목록 확인
npm run pipe -- post-telegram --status

# 제휴 링크 상태 확인
npm run pipe -- links list

# 다음 게시 예정 메시지 미리보기
npm run pipe -- post-telegram --dry-run
```
