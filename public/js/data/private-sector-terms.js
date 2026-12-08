// GLOW-OWNED. B5 (client call, Dec 2026): "company is easy, you just keyword the name of the company…
// what about sector — sector insight, sector activity, anything that's happening in the sector."
// Pure: no DOM, no network. Shared by scripts/build-private-sector-news.mjs and the browser.
//
// One reviewed list of words per private-market sector (the sector names data/private-sectors.js makes
// one). A headline joins a sector when it carries one of that sector's words — in the HEADLINE only,
// never the standfirst, the same rule as the tracked news keywords. It is a TOPIC, never a direction,
// and never a claim that the story is about any one company.
//
// Stock-market chatter is left out: a headline about a share price, a target or the index moving is
// about trading in a listed stock, not about what is happening in the sector.

const w = (...terms) => terms;
/** Sector → the words that put a headline in it. Matched case-insensitively on word boundaries,
 *  except the all-capital acronyms below (AI, EV, OTT, …), which must be written in capitals. */
export const SECTOR_TERMS = {
  Fintech: w('fintech', 'fintechs', 'digital lending', 'digital lender', 'digital payments', 'UPI', 'payment aggregator', 'payment aggregators', 'neobank', 'NBFC', 'NBFCs', 'microfinance', 'BNPL', 'buy now pay later', 'insurtech', 'wealthtech', 'payments bank', 'credit card', 'credit cards'),
  Ecommerce: w('e-commerce', 'ecommerce', 'quick commerce', 'q-commerce', 'quick-commerce', 'online retail', 'D2C', 'direct-to-consumer', 'Flipkart', 'Meesho', 'Blinkit', 'Instamart', 'Zepto', 'online shopping', 'festive sale', 'festive sales'),
  'Enterprise Tech': w('SaaS', 'enterprise software', 'cybersecurity', 'cyber security', 'cloud computing', 'data centre', 'data centres', 'data center', 'data centers'),
  Cleantech: w('EV', 'EVs', 'electric vehicle', 'electric vehicles', 'electric two-wheeler', 'electric two-wheelers', 'solar', 'renewable', 'renewables', 'green hydrogen', 'battery storage', 'BESS', 'wind energy', 'wind power', 'clean energy', 'carbon credit', 'carbon credits', 'net zero', 'net-zero', 'cleantech', 'waste management', 'solid waste'),
  Healthtech: w('healthtech', 'health tech', 'telemedicine', 'digital health', 'medtech', 'medical devices', 'medical device', 'diagnostics', 'healthcare'),
  AI: w('AI', 'GenAI', 'artificial intelligence', 'generative AI', 'LLM', 'LLMs', 'large language model', 'AI agents', 'agentic'),
  'Consumer Services': w('food delivery', 'ride-hailing', 'ride hailing', 'cab aggregator', 'cab aggregators', 'home services', 'gig workers', 'gig worker'),
  'Advanced Hardware & Technology': w('semiconductor', 'semiconductors', 'chipmaking', 'chip manufacturing', 'electronics manufacturing', 'drone', 'drones', 'robotics', 'defence tech', 'defense tech'),
  Deeptech: w('deeptech', 'deep tech', 'deep-tech', 'quantum computing', 'spacetech', 'space tech', 'space startup', 'space startups', 'satellite', 'satellites', 'nanotech', 'nanotechnology'),
  'Media & Entertainment': w('OTT', 'streaming', 'online gaming', 'real-money gaming', 'real money gaming', 'esports', 'creator economy', 'box office', 'animation'),
  Edtech: w('edtech', 'ed-tech', 'online education', 'coaching centres', 'coaching centers', 'upskilling'),
  Traveltech: w('traveltech', 'travel tech', 'online travel', 'tourism', 'hospitality', 'hotels', 'air travel', 'airfares'),
  Agritech: w('agritech', 'agri-tech', 'agriculture', 'farmers', 'kharif', 'rabi', 'crop', 'crops', 'fertiliser', 'fertilizer', 'fertilisers', 'fertilizers', 'dairy'),
  Proptech: w('proptech', 'real estate', 'housing sales', 'home sales', 'RERA', 'coworking', 'co-working', 'flexible workspace'),
  Logistics: w('logistics', 'warehousing', 'freight', 'supply chain', 'courier', 'last-mile', 'last mile delivery'),
  'Enterprise Services': w('staffing', 'global capability centre', 'global capability centres', 'global capability center', 'global capability centers', 'GCC', 'GCCs', 'outsourcing'),
  Foodtech: w('foodtech', 'food tech', 'food delivery', 'cloud kitchen', 'cloud kitchens', 'QSR', 'restaurant', 'restaurants'),
  'Alcoholic Beverages': w('liquor', 'alcobev', 'beer', 'whisky', 'whiskey', 'spirits', 'wine'),
  // B3 (8 Dec 2026): sectors the family's own private companies are in that the deal feed has no name for —
  // each found by a web search of the company (sources in data/family-private-sectors.js).
  Manufacturing: w('manufacturing', 'auto components', 'auto component', 'auto parts', 'fasteners', 'capital goods', 'engineering goods', 'machine tools', 'PLI scheme', 'factory output', 'industrial production'),
  'Oil & Gas': w('crude oil', 'oil and gas', 'oil & gas', 'natural gas', 'LNG', 'upstream', 'oil exploration', 'OALP', 'ONGC', 'oilfield', 'oilfields'),
  'Financial Services': w('wealth management', 'mutual fund', 'mutual funds', 'AMFI', 'SIP inflows', 'unlisted shares', 'AIF', 'AIFs', 'PMS', 'NBFC', 'NBFCs', 'wealth managers'),
  'Power & Electrical Equipment': w('transformer', 'transformers', 'power transmission', 'transmission lines', 'power grid', 'discom', 'discoms', 'electricity demand', 'power demand', 'peak demand', 'substation', 'substations'),
  Infrastructure: w('infrastructure', 'construction', 'EPC', 'MEP', 'infra projects', 'metro rail', 'highway', 'highways'),
  Retail: w('retailer', 'retailers', 'retail chain', 'retail chains', 'retail store', 'retail stores', 'retail space', 'supermarket', 'supermarkets', 'grocery', 'hypermarket', 'gourmet', 'modern trade'),
};

// Headlines about trading in a listed stock or the market, not about the sector.
export const MARKET_CHATTER = /\b(shares?|stocks?|share price|target price|sensex|nifty|multibagger|52-week|brokerages?|buy rating|sell rating|rally|rallies|surges?|slumps?|tanks?|zooms?|jumps?|plunges?|soars?|upper circuit|lower circuit|stock market|market cap|ipo gmp|gmp|target prices?|target of|top picks?|picks|trade spotlight|how should you trade|subscribe for|stocks to (?:buy|watch))\b/i;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isAcronym = (t) => /^[A-Z][A-Z0-9]+s?$/.test(t);

function compile(terms) {
  const caps = terms.filter(isAcronym), words = terms.filter((t) => !isAcronym(t));
  const parts = [];
  if (words.length) parts.push(new RegExp(`(?<![\\w-])(${words.map(esc).join('|')})(?![\\w-])`, 'i'));
  if (caps.length) parts.push(new RegExp(`(?<![\\w-])(${caps.map(esc).join('|')})(?![\\w-])`));
  return parts;
}
const COMPILED = new Map(Object.entries(SECTOR_TERMS).map(([sector, terms]) => [sector, compile(terms)]));

/** The sectors a headline is about, each with the word that put it there; [] for market chatter. */
export function sectorsOfHeadline(title) {
  const text = String(title || '');
  if (!text || MARKET_CHATTER.test(text)) return [];
  const out = [];
  for (const [sector, parts] of COMPILED) {
    for (const re of parts) { const m = re.exec(text); if (m) { out.push({ sector, term: m[1] }); break; } }
  }
  return out;
}
export const SECTORS_WITH_TERMS = Object.keys(SECTOR_TERMS);
