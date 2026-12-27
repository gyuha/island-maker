<!-- forge-slug: island-engine -->
<!-- task: 2 -->
<!-- part: 2/4 -->
<!-- tdd: off -->
# 디오라마 렌더링과 섬 지형·바다·사계절

## Goal / Non-goals
- Goal: 원본의 분위기(틸트시프트, 얕은 청록 바다와 포말, 따뜻한 빛, 사계절 파동 전환, 낮밤)를 새 코드로 구현한다
- Non-goals: 모바일 최적화 프리셋 세분화

## Source of truth
- Glossary terms: none
- Related ADRs: none
- Definition of Done: 빌드된 게임이 섬·바다·하늘을 그리고 계절과 시각을 바꿀 수 있다

## Work slices
- [ ] S1. 지형 높이장·섬 넓히기·물길 — completion criterion: 단위 테스트 통과
- [ ] S2. 바다·하늘·후처리 — completion criterion: 스크린샷에서 확인
- [ ] S3. 풀·눈·계절 재질 — completion criterion: 네 계절 스크린샷에서 확인 (depends: S1)
