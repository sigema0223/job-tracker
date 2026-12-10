// "London, England, GBR" → "런던", "Seoul, Korea / Remote" → "서울 외 1": one short place name for the board.

const CITIES: [RegExp, string][] = [
  [/london/i, "런던"],
  [/cambridge,?\s*(uk|england|united kingdom|cambridgeshire|gbr)|^cambridge$/i, "케임브리지"],
  [/oxford/i, "옥스퍼드"],
  [/manchester/i, "맨체스터"],
  [/edinburgh/i, "에든버러"],
  [/bristol/i, "브리스톨"],
  [/birmingham,?\s*(uk|england|gbr|united)|^birmingham$/i, "버밍엄"],
  [/leeds/i, "리즈"],
  [/glasgow/i, "글래스고"],
  [/belfast/i, "벨파스트"],
  [/reading,?\s*(uk|england|gbr|berkshire|united)|^reading$/i, "레딩"],
  [/guildford/i, "길퍼드"],
  [/newcastle/i, "뉴캐슬"],
  [/nottingham/i, "노팅엄"],
  [/sheffield/i, "셰필드"],
  [/brighton/i, "브라이턴"],
  [/milton keynes/i, "밀턴킨스"],
  [/swindon/i, "스윈던"],
  [/swansea/i, "스완지"],
  [/cardiff/i, "카디프"],
  [/서울|seoul/i, "서울"],
  [/판교|pangyo|성남|seongnam|분당|bundang/i, "판교"],
  [/수원|suwon/i, "수원"],
  [/용인|yongin/i, "용인"],
  [/화성|hwaseong/i, "화성"],
  [/평택|pyeongtaek/i, "평택"],
  [/이천|icheon/i, "이천"],
  [/인천|incheon/i, "인천"],
  [/대전|daejeon/i, "대전"],
  [/대구|daegu/i, "대구"],
  [/부산|busan/i, "부산"],
  [/울산|ulsan/i, "울산"],
  [/창원|changwon/i, "창원"],
  [/구미|gumi/i, "구미"],
  [/광주|gwangju/i, "광주"],
  [/세종|sejong/i, "세종"],
  [/경기|gyeonggi/i, "경기"],
];
const REGION_NAME: Record<string, string> = { UK: "영국", KR: "한국" };

export function placeLabel(location: string | null | undefined, region: string): string {
  const loc = String(location ?? "").trim();
  const parts = loc.split(/\s*[/;|]\s*|\s+·\s+/).filter(Boolean);
  const found: string[] = [];
  let rest = 0;
  for (const p of parts) {
    const hit = CITIES.find(([re]) => re.test(p));
    if (hit && !found.includes(hit[1])) found.push(hit[1]);
    else if (!hit) rest++;
  }
  if (found.length) {
    const more = found.length - 1 + rest;
    return more > 0 ? `${found[0]} 외 ${more}` : found[0];
  }
  if (/remote|원격|재택/i.test(loc)) return "원격";
  if (/^(united kingdom|uk|great britain|england|gbr)$/i.test(loc)) return "영국";
  if (/^(south korea|korea|republic of korea|대한민국|한국)$/i.test(loc)) return "한국";
  // nothing city-like: a short label as written (EMEA, Europe), else the country
  if (loc && loc.length <= 16 && !/\d+ locations?/i.test(loc)) return loc.replace(/,?\s*(GBR|GB|KOR)$/i, "");
  return REGION_NAME[region] ?? (loc.slice(0, 16) || "—");
}
