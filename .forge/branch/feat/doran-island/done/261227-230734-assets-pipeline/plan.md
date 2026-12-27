<!-- forge-slug: assets-pipeline -->
<!-- task: 1 -->
<!-- part: 1/4 -->
<!-- tdd: off -->
# 한국 소재 모델(sculta)과 텍스처(Draw Things) 파이프라인

## Goal / Non-goals
- Goal: 한옥 부재·소품·동물 모델을 sculta 스크립트로, 표면·잎 텍스처를 Draw Things로 만들고 한 명령으로 다시 빌드되게 한다
- Non-goals: 원본 게임의 모델·텍스처·코드 재사용

## Source of truth
- Glossary terms: none
- Related ADRs: none
- Definition of Done: `npm run check:assets`가 0으로 끝난다

## Work slices
- [ ] S1. 텍스처 생성·후처리 도구 — completion criterion: public/tex에 타일·잎·그림이 있고 이음매가 보이지 않는다
- [ ] S2. sculta 모델 전량 — completion criterion: `npm run models`가 strict로 모두 통과한다
- [ ] S3. 에셋 검사 — completion criterion: `npm run check:assets`가 0으로 끝난다 (depends: S1, S2)
