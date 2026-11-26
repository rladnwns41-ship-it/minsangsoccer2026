# STADIUM 1인칭 축구 (minsangsoccer2026)

Three.js로 만든 웹 실사 축구 게임. 온라인 방(매칭)은 Firebase, 정적 파일과 예전 WebSocket 서버는 `server.js`(Node)가 맡습니다.

## 로컬 실행

```bash
npm install
npm start
# → http://localhost:3000
```

Windows는 `start.bat` 더블클릭으로도 켤 수 있어요 (`stop.bat`으로 끄기).

## Render 배포

1. 이 저장소를 GitHub에 올립니다.
2. Render → **New +** → **Blueprint** → 이 저장소 선택 → `render.yaml`대로 자동 설정됩니다.
   (직접 만들 때는 **Web Service**, Runtime `Node`, Build `npm install`, Start `npm start`)
3. 포트는 Render가 주는 `PORT` 환경변수를 자동으로 씁니다.

환경변수 (선택)
- `HALF_SECONDS`: 전반 길이(초), 기본 240

## 구조

- `server.js` — 정적 파일 서버 + WebSocket 경기 서버
- `public/` — 게임 (index.html, js/, assets/, vendor/three)
