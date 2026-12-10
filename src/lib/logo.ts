import { companyKey } from "./dedupe";

// Company website for the logo next to its name. Known companies by key (as companyKey makes it);
// others from a posting link on the company's own site. No domain → a letter tile instead.
const KNOWN: Record<string, string> = {
  anthropic: "anthropic.com", scale: "scale.com", stripe: "stripe.com", databricks: "databricks.com", cloudflare: "cloudflare.com",
  figma: "figma.com", monzo: "monzo.com", coupang: "coupang.com", palantir: "palantir.com", openai: "openai.com", cohere: "cohere.com",
  elevenlabs: "elevenlabs.io", synthesia: "synthesia.io", notion: "notion.so", ramp: "ramp.com", holistic: "holisticai.com",
  jump: "jumptrading.com", tradedesk: "thetradedesk.com", quadrature: "quadrature.ai", moloco: "moloco.com", uipath: "uipath.com",
  tripadvisor: "tripadvisor.com", optiver: "optiver.com", imc: "imc.com", man: "man.com", drw: "drw.com", point72: "point72.com",
  goodnotes: "goodnotes.com", helsing: "helsing.ai", onestream: "onestream.com", samsara: "samsara.com",
  hudsonriver: "hudsonrivertrading.com", trainline: "thetrainline.com", ripple: "ripple.com", squarepoint: "squarepoint-capital.com",
  marshallwace: "mwam.com", graphcore: "graphcore.ai", cambridgeconsultants: "cambridgeconsultants.com", quberesearch: "qube-rt.com",
  schonfeld: "schonfeld.com", canonical: "canonical.com", addepar: "addepar.com", maven: "mavensecurities.com",
  aisecurityinstitute: "aisi.gov.uk", gravitonresearch: "gravitonresearch.com", keyrock: "keyrock.com", mistral: "mistral.ai",
  incidentio: "incident.io", hawkeyeinnovations: "hawkeyeinnovations.com", fractile: "fractile.ai", motorway: "motorway.co.uk",
  allicabank: "allica.bank", wintermute: "wintermute.com", paconsulting: "paconsulting.com", ttp: "ttp.com",
  dataintellect: "dataintellect.com", wise: "wise.com", asos: "asos.com", netcompany: "netcompany.com", luminance: "luminance.com",
  capula: "capula.com", oxfordquantumcircuits: "oqc.tech", amazon: "amazon.com", nvidia: "nvidia.com", google: "google.com",
  googledeepmind: "deepmind.google", meta: "meta.com", apple: "apple.com", microsoft: "microsoft.com", tiktok: "tiktok.com",
  bytedance: "bytedance.com", susquehanna: "sig.com", goldmansachs: "goldmansachs.com", jpmorganchase: "jpmorganchase.com",
  jpmorgan: "jpmorganchase.com", morganstanley: "morganstanley.com", barclays: "barclays.com", citi: "citi.com",
  deutschebank: "db.com", hsbc: "hsbc.com", bloomberg: "bloomberg.com", janestreet: "janestreet.com", citadel: "citadel.com",
  citadelsecurities: "citadelsecurities.com", gresearch: "gresearch.com", astrazeneca: "astrazeneca.com", autodesk: "autodesk.com",
  aveva: "aveva.com", bailliegifford: "bailliegifford.com", blackrock: "blackrock.com", blackstone: "blackstone.com", bp: "bp.com",
  brevanhoward: "brevanhoward.com", centrica: "centrica.com", crowdstrike: "crowdstrike.com", dowjones: "dowjones.com",
  expedia: "expedia.com", factset: "factset.com", houlihanlokey: "hl.com", lloydsbanking: "lloydsbankinggroup.com", lseg: "lseg.com",
  mandg: "mandg.com", mufg: "mufg.jp", natwest: "natwestgroup.com", pimco: "pimco.com", pwc: "pwc.com", rbc: "rbc.com",
  rollsroyce: "rolls-royce.com", shell: "shell.com", vanguard: "vanguard.com", visa: "visa.com", spotify: "spotify.com",
  naver: "navercorp.com", naverwebtoon: "webtoonscorp.com", kakao: "kakaocorp.com", krafton: "krafton.com", daangn: "daangn.com",
  toss: "toss.im", woowabrothers: "woowahan.com", samsungelectronics: "samsung.com", samsungsds: "samsungsds.com",
  skhynix: "skhynix.com", sktelecom: "sktelecom.com", lgelectronics: "lg.com", lgcns: "lgcns.com", line: "linecorp.com",
  lineplus: "linepluscorp.com", nexon: "nexon.com", ncsoft: "ncsoft.com", netmarble: "netmarble.com", hyundaimotor: "hyundai.com",
  hyundaimobis: "mobis.co.kr", posco: "posco.com", kt: "kt.com", furiosa: "furiosa.ai", rebellions: "rebellions.ai",
  upstage: "upstage.ai",
};

// job boards and aggregators: their host says nothing about the company
const NOT_COMPANY = /greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|workable\.com|bamboohr\.com|simplify\.jobs|saramin\.co\.kr|jobkorea\.co\.kr|jumpit|wanted\.co\.kr|linkedin\.com|reed\.co\.uk|adzuna|indeed|recruiter\.co\.kr|ninehire|greetinghr|oraclecloud|successfactors|icims|taleo|eightfold|phenom|avature|teamtailor|personio|recruitee|amazon\.jobs|google\.com\/about/i;

/** "careers.daangn.com" → "daangn.com", "jobs.example.co.uk" → "example.co.uk" */
function siteOf(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (NOT_COMPANY.test(host)) return "";
    const parts = host.split(".");
    const two = /^(co|ac|or|go|gov|com|net)\.(uk|kr|jp)$/.test(parts.slice(-2).join("."));
    return parts.slice(two ? -3 : -2).join(".");
  } catch {
    return "";
  }
}

/** Website domain for a company, from the known list or one of its posting links; "" when unknown. */
export function companyDomain(company: string, urls: string[] = []): string {
  const k = companyKey(company);
  if (KNOWN[k]) return KNOWN[k];
  for (const u of urls) {
    const d = siteOf(u);
    if (d) return d;
  }
  return "";
}
