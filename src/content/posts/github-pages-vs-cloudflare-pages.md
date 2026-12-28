---
title: "무료 정적 사이트 배포 비교: GitHub Pages vs Cloudflare Pages"
description: Git 저장소와 바로 연동되는 무료 정적 호스팅 GitHub Pages와 글로벌 CDN·프리뷰 기능을 제공하는 Cloudflare Pages의 차이를 정리합니다.
slug: github-pages-vs-cloudflare-pages
pubDate: 2026-12-25
updatedDate: 2026-12-28
category: workflow
tags:
  - 정적 사이트
  - GitHub Pages
  - Cloudflare Pages
  - 배포 자동화
sources:
  - https://pages.github.com/
  - https://pages.cloudflare.com/
links:
  - github-pages-official
  - cloudflare-pages-official
status: published
disclosure_mode: auto
---

## 핵심 요약

- 코드와 글을 한 저장소에서 관리하며 가장 단순한 무료 배포 흐름을 원한다면 {{link:github-pages-official}}가 잘 맞습니다.
- 글로벌 엣지 배포, 비공개 저장소 연동, 브랜치별 미리보기 URL이 필요하다면 {{link:cloudflare-pages-official}}를 함께 검토할 수 있습니다.
- 두 서비스 모두 정적 사이트 생성기(Astro, Hugo 등)와 쉽게 결합되므로, 나중에 필요해질 때 이전하기도 부담이 적습니다.

## 비교표

| 구분 | {{link:github-pages-official}} | {{link:cloudflare-pages-official}} |
| --- | --- | --- |
| 기본 연동 | GitHub 저장소 직접 연결 · Actions 빌드 | Git 저장소 연결 또는 CLI 직접 업로드 |
| 기본 주소 형식 | `<아이디>.github.io/<저장소명>/` | `<프로젝트>.pages.dev` |
| 공개/비공개 여부 | 무료 요금제는 공개 저장소 기준 | 무료 티어에서도 다양한 배포 구성 지원 |
| 서버 확장성 | 정적 HTML/CSS/JS 배포 중심 | Workers/Functions 결합 확장 가능 |
| 추천 용도 | 기술 블로그·문서·장기 누적형 큐레이션 | 커스텀 도메인·프리뷰·성능 최적화 사이트 |

## 장단점 및 추천 대상

### 장점
- **GitHub Pages**: 별도 호스팅 계정 없이 GitHub 저장소 하나로 버전 관리·품질 검사·배포까지 끝낼 수 있습니다.
- **Cloudflare Pages**: 글로벌 네트워크 기반 전송과 브랜치 프리뷰, 빠른 커스텀 도메인·SSL 관리가 강점입니다.

### 주의할 점 / 한계
- GitHub Pages는 프로젝트 저장소를 하위 경로(`/저장소명/`)로 배포하므로 내부 링크와 사이트맵 `base` 경로를 맞춰야 합니다.
- Cloudflare Pages는 무료 티어의 월 빌드 횟수 등 최신 한도를 공식 문서에서 확인하는 것이 안전합니다.

### 이런 분께 추천
- **GitHub 저장소 하나로 유지비 0원 블로그를 바로 시작하고 싶은 경우**: {{link:github-pages-official|GitHub Pages 공식 안내 보기}}
- **비공개 저장소·프리뷰 환경·엣지 기능을 활용하고 싶은 경우**: {{link:cloudflare-pages-official|Cloudflare Pages 공식 안내 보기}}

## 출처 및 확인일

- https://pages.github.com/
- https://pages.cloudflare.com/
- 확인일: 2026-12-25 (저장소·빌드·대역폭 한도는 공식 문서 기준 확인 필요)
