// "한국: 중견 이상만" on the board. A Korean company counts when 사람인's 기업형태 (stored in companies.size
// by scripts/fetch-kr-boards.mjs) says 대기업, 1000대기업, 중견기업, 코스피 or 공기업/공사, or when it is one of a few
// well-known names that 사람인 may still list as 중소기업 or 스타트업 (네카라쿠배당토 and friends).

const BIG_SIZE = /대기업|1000대|중견|코스피|유가증권|공기업|공사|준정부|공공기관/;

// group prefixes and well-known names, matched against the start of the cleaned name
const FAMOUS =
  /^(삼성|sk|에스케이|lg|엘지|현대|기아|롯데|한화|cj|씨제이|gs|지에스|포스코|posco|hd|신세계|이마트|두산|kt|케이티|lig|효성|한진|대한항공|ls|코웨이|아모레|네이버|naver|카카오|kakao|라인|line|쿠팡|coupang|우아한|배달의민족|당근|토스|비바리퍼블리카|크래프톤|krafton|넥슨|nexon|엔씨|ncsoft|넷마블|스마일게이트|펄어비스|nhn|무신사|야놀자|컬리|리벨리온|퓨리오사|업스테이지|하이퍼커넥트|몰로코|센드버드|뤼이드|직방|오늘의집|버킷플레이스|두나무|빗썸|하이브|cj올리브)/;

const clean = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\(재\)|재단법인|\s+/g, "");

/** true when a Korean company is 중견 or bigger, by 사람인's 기업형태 or the well-known list. */
export function isBigKr(company: string, size: string | null | undefined): boolean {
  if (size && BIG_SIZE.test(size)) return true;
  return FAMOUS.test(clean(company));
}
