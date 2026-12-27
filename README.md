# 도란섬

바다 위에 나만의 작은 한국 섬을 꾸미는 브라우저 3D 게임입니다. 땅을 솟게 하고, 한옥을 끌어 짓고, 담과 길을 두르고, 다 지으면 직접 걸어 다닙니다.

**바로 하기: https://gyuha.com/island-maker/**

![도란섬](docs/doran.jpg)

화면 분위기와 조작감은 웹 게임 Tidenook을 참고했습니다. 원본의 코드·모델·텍스처는 쓰지 않았고 모두 새로 만들었습니다.

## 실행

Node 22.12 이상과 WebGL2를 지원하는 브라우저가 필요합니다.

```bash
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 로 빌드
npm run preview  # 빌드 결과 확인
```

## 할 수 있는 것

| 도구 | 하는 일 |
| --- | --- |
| 손 | 물체를 옮깁니다. 지붕을 위로 끌면 층이 오르고, 고른 집의 벽을 끌면 넓어집니다 |
| 섬 · 땅 · 물 | 바다에서 땅을 솟게 하고, 높낮이를 고치고, 시내와 연못을 냅니다 |
| 한옥 | 기와집·초가집·너와집·제주 돌집·궁궐 전각·산사 법당·누각 7종을 끌어서 짓습니다 |
| 담 · 길 | 길이 담을 지나면 문이 생기고, 물 위를 지나면 다리가 됩니다 |
| 초목 · 살림 · 동물 | 소나무·벚나무·장독대·장승·진돗개 등을 놓습니다 |
| 지우개 | 문질러 지웁니다 |

산책(1·3인칭), 사진(필터 5종), 사계절·날씨·낮밤, 조건을 갖추면 이사 오는 꼬마 도깨비 도감이 있습니다. 섬은 브라우저에 자동 저장되고 메뉴에서 파일로 내보낼 수 있습니다.

### 조작

| 입력 | 동작 |
| --- | --- |
| `1`~`0` | 도구 고르기 |
| 오른쪽 끌기 · 휠 · 스페이스+끌기 | 돌리기 · 당기기 · 옮기기 |
| `Shift`+휠 | 붓 크기 |
| `R` · `Delete` | 고른 물체 돌리기 · 치우기 |
| `Ctrl/⌘+Z` · `Shift`를 더하면 | 되돌리기 · 다시 하기 |
| 산책 중 `WASD` · `Shift` · 스페이스 · `V` | 걷기 · 달리기 · 뛰기 · 눈높이 바꾸기 |

## 모델과 텍스처

모델은 `assets/models/*.sculta` 스크립트를 [sculta](https://github.com/wrong-nebula/sculta)로 빌드하고, 텍스처는 로컬 [Draw Things](https://drawthings.ai) API(`http://localhost:7860`)로 생성합니다. 결과물이 저장소에 들어 있으므로 게임을 실행하는 데에는 둘 다 필요 없습니다.

```bash
npm run models        # 모델 전체를 다시 빌드
npm run textures      # 텍스처 생성과 후처리
npm run check:assets  # 원본과 결과물이 맞는지 검사
```

```mermaid
flowchart LR
  A[".sculta 스크립트"] --> B["sculta 빌드"] --> C["models.pack"]
  D["textures.json 프롬프트"] --> E["Draw Things"] --> F["이음매·색·투명도 후처리"] --> G["public/tex"]
  C --> H["게임"]
  G --> H
  classDef src fill:#fdf1d6,stroke:#2b3a4c,color:#2b3a4c
  classDef tool fill:#bfe3e0,stroke:#2b3a4c,color:#2b3a4c
  classDef out fill:#f6c9cf,stroke:#2b3a4c,color:#2b3a4c
  class A,D src
  class B,E,F tool
  class C,G,H out
```

## 코드 구조

입력은 도구가 받아 섬 데이터를 바꾸고, 바뀐 데이터로 3D 물체를 다시 만들어 그립니다.

- `src/game/` — 도구, 물체, 되돌리기, 저장, 산책
- `src/world/` — 지형 높이장, 바다, 한옥·담·길 생성기, 초목, 동물
- `src/gfx/` — 재질, 하늘, 후처리(틸트시프트·블룸·필터)
- `src/ui/` — 스티커풍 화면과 표지

```
마우스 입력 → 도구 → 섬 데이터 → 물체 생성 → 렌더링·후처리
                         ↓
                     자동 저장
```

## 검사

```bash
npm test      # 지형·건물·저장 단위 테스트
npm run e2e   # 설치된 Chrome으로 빌드본을 실제 마우스로 조작
npm run perf  # 기본 섬의 프레임 시간
```
