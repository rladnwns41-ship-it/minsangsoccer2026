const LONG = ['manchester', 'manutd', 'manunited', 'mancity', 'chelsea', 'arsenal', 'liverpool', 'tottenham', 'hotspur', 'newcastle', 'astonvilla', 'westham', 'everton', 'leicester', 'brighton', 'wolverhampton', 'wolves', 'crystalpalace', 'fulham', 'brentford', 'bournemouth', 'nottingham', 'southampton', 'leedsunited', 'burnley', 'sunderland', 'ipswich', 'watford', 'norwich',
  'realmadrid', 'madrid', 'barcelona', 'barca', 'atletico', 'sevilla', 'valencia', 'villarreal', 'realbetis', 'realsociedad', 'athleticbilbao', 'bilbao', 'osasuna', 'girona', 'celtavigo', 'espanyol', 'getafe', 'mallorca',
  'bayern', 'munchen', 'muenchen', 'munich', 'dortmund', 'borussia', 'leverkusen', 'leipzig', 'schalke', 'frankfurt', 'stuttgart', 'wolfsburg', 'gladbach', 'werderbremen', 'hoffenheim', 'unionberlin', 'hertha',
  'juventus', 'internazionale', 'intermilan', 'acmilan', 'napoli', 'lazio', 'atalanta', 'fiorentina', 'torino', 'bologna', 'sampdoria', 'genoa',
  'parissaintgermain', 'paris', 'olympique', 'marseille', 'monaco', 'lyon', 'lille', 'rennes', 'nantes', 'nice',
  'ajax', 'feyenoord', 'psveindhoven', 'eindhoven', 'benfica', 'sporting', 'fcporto', 'celtic', 'rangers', 'galatasaray', 'fenerbahce', 'besiktas', 'anderlecht', 'clubbrugge', 'salzburg', 'shakhtar', 'dynamokyiv', 'zenit', 'spartak',
  'bocajuniors', 'riverplate', 'flamengo', 'palmeiras', 'corinthians', 'santos', 'saopaulo', 'fluminense', 'intermiami', 'lagalaxy', 'galaxy', 'alnassr', 'alhilal', 'alittihad', 'alahli', 'kashima', 'urawa', 'yokohama', 'kawasaki', 'guangzhou', 'shanghai',
  'jeonbuk', 'ulsan', 'pohang', 'steelers', 'suwon', 'fcseoul', 'incheon', 'daegu', 'daejeon', 'gwangju', 'gangwon', 'seongnam', 'busanipark', 'jeonnam', 'gyeongnam', 'gimcheon', 'anyang', 'bucheon', 'hyundai', 'samsung',
  'fifa', 'uefa', 'premierleague', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'kleague', 'championsleague', 'nationalteam'];
const SHORT = ['psg', 'mufc', 'mcfc', 'lfc', 'cfc', 'afc', 'thfc', 'fcb', 'bvb', 'juve', 'inter', 'milan', 'roma', 'atleti', 'om', 'ol', 'psv', 'rma', 'acm', 'utd', 'city', 'spurs', 'reds', 'gunners', 'blues', 'toffees', 'magpies', 'kfa', 'kfc'];
const KO = ['맨유', '맨시티', '맨체스터', '멘체스터', '첼시', '아스날', '아스널', '리버풀', '토트넘', '토트남', '스퍼스', '뉴캐슬', '아스톤빌라', '애스턴빌라', '웨스트햄', '에버턴', '에버튼', '레스터', '브라이튼', '울버햄튼', '울버햄프턴', '울브스', '크리스탈팰리스', '팰리스', '풀럼', '브렌트포드', '본머스', '노팅엄', '사우샘프턴', '번리', '선덜랜드', '왓포드', '노리치',
  '레알', '마드리드', '바르셀로나', '바르사', '바르샤', '아틀레티코', '아틀레티', '세비야', '발렌시아', '비야레알', '베티스', '소시에다드', '빌바오', '지로나', '에스파뇰',
  '바이에른', '바이언', '뮌헨', '도르트문트', '돌문', '보루시아', '레버쿠젠', '라이프치히', '샬케', '프랑크푸르트', '슈투트가르트', '볼프스부르크', '묀헨글라트바흐', '글라트바흐', '브레멘', '호펜하임', '헤르타',
  '유벤투스', '유벤', '인테르', '인터밀란', '밀란', '나폴리', '로마', '라치오', '아탈란타', '피오렌티나', '토리노', '볼로냐', '삼프도리아', '제노아',
  '파리생제르맹', '파리', '마르세유', '모나코', '리옹', '낭트',
  '아약스', '페예노르트', '에인트호번', '아인트호벤', '벤피카', '스포르팅', '포르투', '셀틱', '레인저스', '갈라타사라이', '페네르바체', '베식타스', '안더레흐트', '브뤼헤', '잘츠부르크', '샤흐타르', '제니트',
  '보카주니어스', '리버플레이트', '플라멩구', '팔메이라스', '코린치안스', '산투스', '상파울루', '플루미넨시', '인터마이애미', '갤럭시', '알나스르', '알힐랄', '알이티하드', '알아흘리', '가시마', '우라와', '요코하마', '가와사키', '광저우', '상하이',
  '전북', '울산', '포항', '스틸러스', '수원', '서울', '인천', '대구', '대전', '광주', '강원', '성남', '부산', '아이파크', '전남', '드래곤즈', '경남', '김천', '상무', '안양', '부천', '제주', '현대', '삼성', '하나시티즌', '블루윙즈', '현대가', '레드불', '시티즌',
  '국가대표', '대표팀', '프리미어리그', '라리가', '분데스리가', '세리에', '리그앙', '케이리그', 'k리그', '챔피언스리그', '피파', '우에파', '대한축구협회'];
const BAD = ['fuck', 'shit', 'bitch', 'nigg', 'fag', 'cunt', 'dick', 'pussy', 'porn', 'sex', 'nazi', 'hitler', 'rape', '시발', '씨발', '씨빨', '시빨', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '븅신', '좆', '존나', 'ㅈㄴ', '개새', '새끼', 'ㅅㄲ', '미친', 'ㅁㅊ', '지랄', 'ㅈㄹ', '닥쳐', '애미', '애비', '느금', '니미', '엠창', '창녀', '보지', '자지', '섹스', '야동', '한남', '김치녀', '메갈', '일베', '노무', '운지', '틀딱', '장애', '흑형', '깜둥', '쪽바리', '짱깨', '히틀러', '나치', '등신', '또라이', '찐따', '꺼져', '뒤져', '죽어'];
const CODES = ['MUN', 'MNU', 'MCI', 'LIV', 'ARS', 'CHE', 'TOT', 'NEW', 'AVL', 'WHU', 'EVE', 'RMA', 'FCB', 'BAR', 'ATM', 'SEV', 'VAL', 'BAY', 'FCB', 'BVB', 'B04', 'RBL', 'JUV', 'INT', 'ACM', 'NAP', 'ROM', 'LAZ', 'PSG', 'OM', 'OL', 'AJA', 'AJX', 'PSV', 'BEN', 'POR', 'CEL', 'GAL', 'FEN', 'JBH', 'ULS', 'POH', 'SSB', 'SEO', 'FCS', 'KOR', 'KFA', 'FIFA'];
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'l', 'ı': 'i' };
const flat = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[0-9@$!|ı]/g, (c) => LEET[c] || c);
const words = (s) => flat(s).split(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/).filter(Boolean);
const glue = (s) => flat(s).replace(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '');
const squash = (s) => s.replace(/(.)\1+/g, '$1');
const near = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } }
  return e + (a.length - i) + (b.length - j) <= 1;
};
const fuzzy = (g, t) => { for (let L = t.length - 1; L <= t.length + 1; L++) for (let k = 0; k + L <= g.length; k++) if (near(g.slice(k, k + L), t)) return true; return false; };
export function badClub(name) {
  const g = glue(name), sq = squash(g), w = words(name), ko = g.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ]/g, ''), en = g.replace(/[^a-z]/g, '');
  if (!g) return '';
  for (const t of BAD) if (g.includes(t) || sq.includes(t) || ko.includes(t) || en.includes(t)) return '사용할 수 없는 말이 들어 있어요';
  for (const t of LONG) if (g.includes(t) || sq.includes(t) || en.includes(t) || (t.length >= 6 && fuzzy(en, t))) return '실제 구단 · 리그 이름은 쓸 수 없어요';
  for (const t of KO) if (g.includes(t) || ko.includes(t)) return '실제 구단 · 리그 이름은 쓸 수 없어요';
  const ws = new Set([...w, ...w.map((x) => x.replace(/^(fc|afc|cf|sc|ac|as|ss|sv|vfb|vfl|rc|cd|ud|sd|rcd|og)(?=[a-z]{3})/, '').replace(/(fc|cf|sc|ac|utd)$/, ''))]);
  for (const t of SHORT) if (ws.has(t) || g === t || g === 'fc' + t || g === t + 'fc') return '실제 구단 · 리그 이름은 쓸 수 없어요';
  return '';
}
export function badCode(code) { const c = String(code || '').toUpperCase(); return !c ? '' : CODES.includes(c) || badClub(c) ? '실제 구단 약칭은 쓸 수 없어요' : ''; }
