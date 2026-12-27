# LOOP — 한국 분위기의 섬을 만드는 브라우저 3D 게임 「도란섬」
started: 2026-12-27
replan-round: 0
replan-cap: 3
budget-tokens: none
budget-spent: 0 · since: 2026-12-27T13:19:45Z
wall: none

## Stop-condition checks (ALL must pass)
- [ ] C1. `npm run check:assets` → exit 0. 모든 모델이 assets/models/*.sculta를 sculta --strict로 다시 빌드한 결과와 같고, 모든 텍스처가 provenance.json의 Draw Things 기록(sha256)과 일치하며 단색이 아니다
- [ ] C2. `npm run build` → exit 0
- [ ] C3. `npm test` → 모두 통과 (지형·되돌리기·저장 왕복·건물 생성의 결과를 검사)
- [ ] C4. `npm run e2e` → 실제 마우스 입력으로 도구 11종이 섬 상태를 바꾸고, 카탈로그 전 항목이 배치되며, 산책·사진·계절·저장이 동작하고, 콘솔 오류 0건
- [ ] C5. `npm run perf` → 기본 섬에서 1400×800 프레임 시간 중앙값 ≤ 20ms
- [ ] C6. 저장소에 원본 게임의 파일이나 URL 참조가 없다 (`git grep -iE 'meshy\.(art|ai|land)' -- src public index.html` → 0건)

## Check progress (updated after EVERY stop-condition run)
- C1~C6: 아직 실행 안 함

## Authorized replan scope
- 실패한 정지 조건에서 직접 이어지는 수정 작업만
- always-halt action classes: prod data mutation/deletion · deploy/release/publish · outbound external comms · irreversible VCS/file destruction · financial/payment · secret/permission change · privacy-data exposure

## Tasks
- assets-pipeline
- island-engine
- korean-builder
- play-modes
