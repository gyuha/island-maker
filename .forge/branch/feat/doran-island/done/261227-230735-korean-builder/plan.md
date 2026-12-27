<!-- forge-slug: korean-builder -->
<!-- task: 3 -->
<!-- part: 3/4 -->
<!-- tdd: off -->
# 한옥·담·길·초목·소품·동물 만들기 도구

## Goal / Non-goals
- Goal: 도구 11종으로 한국적인 섬을 꾸민다. 한옥은 끌어서 크기를 정하고 층·지붕·색을 바꾼다
- Non-goals: 멀티플레이

## Source of truth
- Glossary terms: none
- Related ADRs: none
- Definition of Done: 카탈로그 전 항목이 실제 입력으로 배치되고 되돌리기와 저장이 된다

## Work slices
- [ ] S1. 한옥 생성기 6양식 — completion criterion: 단위 테스트와 스크린샷 확인
- [ ] S2. 담·길·다리·초목·소품·동물 — completion criterion: e2e에서 전 항목 배치
- [ ] S3. 도구 입력·되돌리기·저장 — completion criterion: e2e 통과 (depends: S1, S2)
