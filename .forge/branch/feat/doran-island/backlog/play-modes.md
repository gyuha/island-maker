<!-- forge-slug: play-modes -->
<!-- task: 4 -->
<!-- part: 4/4 -->
<!-- tdd: off -->
# 손그림 UI·산책·사진·도깨비 도감·소리

## Goal / Non-goals
- Goal: 스티커풍 손그림 UI, 표지, 산책 모드, 사진 모드, 도깨비 도감, 소리를 완성한다
- Non-goals: 계정·공유 서버

## Source of truth
- Glossary terms: none
- Related ADRs: none
- Definition of Done: `npm run e2e`와 `npm run perf`가 통과한다

## Work slices
- [ ] S1. UI와 표지 — completion criterion: 스크린샷에서 원본의 화면 문법과 비교
- [ ] S2. 산책·사진·도감·소리 — completion criterion: e2e 통과 (depends: S1)
- [ ] S3. 문서와 성능 — completion criterion: README와 `npm run perf` (depends: S2)
