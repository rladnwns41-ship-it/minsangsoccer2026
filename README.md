# STADIUM 1인칭 축구 (minsangsoccer2026)

Three.js로 만든 웹 실사 축구 게임. 게임은 전부 브라우저에서 돌고 온라인 방(매칭)은 Firebase가 맡는 **정적 사이트**입니다. `server.js`는 로컬에서 켜볼 때만 씁니다.

## 로컬 실행

```bash
npm install
npm start
# → http://localhost:3000
```

Windows는 `start.bat` 더블클릭으로도 켤 수 있어요 (`stop.bat`으로 끄기).

## Render 배포 (정적 사이트)

1. Render → **New +** → **Blueprint** → 이 저장소 선택 → `render.yaml`대로 **Static Site**로 자동 설정됩니다.
   (직접 만들 때는 **Static Site**, Build Command 비움, Publish Directory `public`)
2. 서버가 없어서 잠들지 않고(무료 Web Service는 15분 뒤 잠듦), CDN으로 빠르게 나갑니다.
3. 온라인 방은 Firebase로 브라우저끼리 연결되므로 따로 설정할 것이 없습니다.

> 예전에 Web Service로 만들어 둔 게 있으면, 그건 지우고 Static Site로 새로 만드세요 (Render는 서비스 종류를 바꿀 수 없음).

## 구조

- `server.js` — 로컬 실행용 파일 서버 (배포에는 안 씀)
- `public/` — 게임 (index.html, js/, assets/, vendor/three)

## 업데이트가 바로 보이게 (캐시 무효화)

커밋 전에 `python3 stamp.py` 를 실행하면 `index.html` 의 CSS·JS 주소에 파일 해시(`?v=`)가 붙어서,
배포 후 브라우저가 예전 파일을 다시 쓰지 않습니다. 설정 화면 제목 아래 **빌드 날짜·해시**로 어떤 버전이 떠 있는지 확인할 수 있어요.
