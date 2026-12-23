// GLOW-OWNED (user, 24 Dec 2026: "same formatting, same detailed and very deep dive" as the Defence report).
// HEALTHTECH (INDIA) — the second built-in theme, and the first that is a SECTOR rather than a supply chain.
// Pure definition: data/themes.js turns it into a theme, scripts/build-theme-tracker.mjs builds its file.
//
// It is `general`: it has no buyer rule (that is the Defence theme's B2B2G screen). What a company does is
// its SEGMENT, reviewed per company:
//   • listed — the exchange's own industry (as Screener prints it) puts a company in, and `listedCompanies`
//     says which segment, read from the company's own Screener description on 24 Dec 2026. A newly listed
//     company whose industry is on the list joins by itself. A name with "healthcare" in it is not enough:
//     most of those are drug makers.
//   • private — the segment in the desk's cited research (scripts/fixtures/theme-private-facts-healthtech.json),
//     else the sub-sector its funding report printed, else words in its own description.
export const HEALTH_SEGMENTS = Object.freeze([
  { id: 'hospitals', label: 'Hospitals, clinics & care centres', subsectors: ['In-Clinic Healthcare', 'Healthcare Services'], words: 'hospitals?|clinics?|dialysis|IVF|fertility|surger(?:y|ies)|eye care|dental care|maternity|physiotherapy centres?' },
  { id: 'diagnostics', label: 'Diagnostics & screening', subsectors: ['Diagnostics', 'Diagnostics Services'], words: 'diagnostics?|patholog\\w*|lab tests?|screening|radiolog\\w*|imaging|blood tests?|genomics? tests?' },
  { id: 'devices', label: 'Medical devices & wearables', subsectors: ['Medtech', 'Healthcare Devices', 'Medical Equipments', 'IoT & Hardware'], words: 'medical devices?|medtech|wearables?|implants?|monitoring devices?|surgical robots?|ECG|sensors?|orthop\\w*' },
  { id: 'software', label: 'Health software & AI', subsectors: ['Healthcare SaaS', 'Healthtech SaaS', 'Application Layer (Health Tech)'], words: 'software|SaaS|AI|artificial intelligence|electronic (?:health|medical) records?|hospital management|revenue cycle|automation' },
  { id: 'online-care', label: 'Online doctors & condition care', subsectors: ['Telemedicine', 'Personalised Care Services', 'Personal Health Management'], words: 'telemedicine|teleconsult\\w*|online (?:doctor|consultation)s?|diabetes|weight loss|chronic|hair (?:loss|fall)|skin ?care' },
  { id: 'mental', label: 'Mental health', subsectors: ['Therapy'], words: 'mental health|therap(?:y|ists?)|psychiatr\\w*|counsell?ing|autism|neurodivers\\w*' },
  { id: 'home', label: 'Home care, elder care & ambulances', subsectors: ['Home Healthcare'], words: 'home (?:health)?care|elder ?care|senior care|ambulances?|emergency response' },
  { id: 'pharmacy', label: 'Pharmacy & medicine delivery', subsectors: ['Online Pharmacy', 'Pharmaceutical'], words: 'pharmac(?:y|ies)|medicines?|e-?pharmacy|generic drugs?' },
  { id: 'biotech', label: 'Biotech & life sciences', subsectors: ['Lifesciences'], words: 'biotech\\w*|biolog(?:y|ics)|therapeutics?|cell therap\\w*|CAR-?T|drug discovery|genom\\w*|CRISPR|proteins?' },
  { id: 'insurance', label: 'Health insurance, benefits & finance', subsectors: [], words: 'health insurance|claims?|employee benefits?|medical (?:loans?|financing)|care financing' },
  { id: 'fitness', label: 'Fitness, wellness & nutrition', subsectors: ['Fitness & Wellness', 'Health & Wellness', 'D2C'], words: 'fitness|wellness|gyms?|yoga|nutrition|supplements?|sleep|longevity|ayurved\\w*' },
]);

const LISTED = {
  hospitals: 'APOLLOHOSP MAXHEALTH MANIPALHOS ASTERDM FORTIS MEDANTA NH KIMS AGARWALEYE RAINBOW YATHARTH JLHL PARKHOSPS HCG KOVAI ARTEMISMED INDRAMEDCO KMCSHIL DRAGARWQ SHALBY GPTHEALTH GKSL UNIHEALTH PARASHLTH LOTUSEYE SANGANI MAITREYA AATMAJ 543943 543346 544013 539378 539428 544231 NEPHROPLUS GAUDIUMIVF ONEGLOBAL HEALTHX HANNAH DASRA MOMSBELIEF ABH KRMAYURVED 544365 NEPHROCARE 524548 534422',
  diagnostics: 'LALPATHLAB VIJAYA METROPOLIS THYROCARE KRSNAA SURAKSHA CHANDAN PRAMODINI NIDAN INVICTA 540788 544673 544220 541299 542918 544482 526504',
  devices: 'POLYMED MOLBIO SMT INTEGRIS TARSONS FISCHER LAXMIDENTL QLINE DENTALKART OSELDEVICE QMSMEDI GML 3BBLACKBIO AVIENCE MHHL 543916 544549 544169 544143 AAKAAR APRAMEYA 531380 540468 538874',
  digital: 'INDGN IKS SAGILITY',
  pharmacy: 'ENTERO MEDPLUS VIJAYPD CREDENT MONOPHARMA 544353',
  insurance: 'MEDIASSIST',
};
export const LISTED_SEGMENTS = Object.freeze([
  { id: 'hospitals', label: 'Hospitals, clinics & care centres' }, { id: 'diagnostics', label: 'Diagnostics' }, { id: 'devices', label: 'Medical devices & supplies' },
  { id: 'digital', label: 'Health IT & outsourcing' }, { id: 'pharmacy', label: 'Pharmacy & distribution' }, { id: 'insurance', label: 'Health-insurance services' },
]);
// The funnel's capture shortens names ("Dr Lalchand. Lab"); these are Screener's own full names, so a small
// company's filings and its price row are one company.
export const LISTED_NAMES = Object.freeze({ "DASRA": "Dasra Healthcare Ltd", "MOMSBELIEF": "Rays of Belief Ltd (Mom’s Belief)", "ABH": "ABH Healthcare Ltd", "KRMAYURVED": "KRM Ayurveda Ltd", "544365": "Shanmuga Hospital Ltd", "NEPHROCARE": "Nephro Care India Ltd", "524548": "Sharma East India Hospitals & Medical Research Ltd", "534422": "Looks Health Services Ltd", "544482": "Star Imaging & Path Lab Ltd", "526504": "Dolphin Medical Services Ltd", "544549": "Earkart Ltd", "544169": "Amkay Products Ltd", "544143": "Royal Sense Ltd", "AAKAAR": "Aakaar Medical Technologies Ltd", "APRAMEYA": "Aprameya Engineering Ltd", "531380": "Centenial Surgical Suture Ltd", "540468": "KMS Medisurgi Ltd", "538874": "Nexus Surgical and Medicare Ltd", "VIJAYPD": "Vijaypd Ceutical Ltd", "CREDENT": "Credent Connect N Care Ltd", "MONOPHARMA": "Mono Pharmacare Ltd", "544353": "Amwill Health Care Ltd", DRAGARWQ: "Dr. Agarwal's Eye Hospital Ltd", LALPATHLAB: "Dr. Lal PathLabs Ltd", SAGILITY: "Sagility Limited", "543943": "Asarfi Hospital Ltd", "543346": "Aashka Hospitals Ltd", "540788": "Aspira Pathlab & Diagnostics Ltd", "544673": "Modern Diagnostic & Research Centre Ltd", "544220": "Clinitech Laboratory Ltd", "541299": "Dr Lalchandani Labs Ltd", "542918": "Gian Lifecare Ltd", "544013": "KK Shah Hospitals Ltd", "539378": "Soni Medicare Ltd", "539428": "Tejnaksh Healthcare Ltd", "544231": "Broach Lifecare Hospital Ltd", "543916": "Hemant Surgical Industries Ltd", UNIHEALTH: "Unihealth Hospitals Ltd", QMSMEDI: "QMS Medical Allied Services Ltd", SANGANI: "Sangani Hospitals Ltd", MAITREYA: "Maitreya Medicare Ltd", AATMAJ: "Aatmaj Healthcare Ltd", MHHL: "Mohini Health & Hygiene Ltd", NIDAN: "Nidan Laboratories & Healthcare Ltd", INVICTA: "Invicta Diagnostic Ltd", AVIENCE: "Avience Biomedicals Ltd", GML: "Galaxy Medicare Ltd" });
const SEGMENT_OF_CODE = new Map(Object.entries(LISTED).flatMap(([seg, codes]) => codes.split(' ').map((c) => [c, seg])));
const SEGMENT_OF_INDUSTRY = { Hospital: 'hospitals', 'Healthcare Service Provider': 'hospitals', 'Medical Equipment & Supplies': 'devices' };
/** The segment of a listed company from its exchange code, else its exchange industry; null = not in the theme. */
export const listedHealthSegment = ({ codes = [], industry = null } = {}) => codes.map((c) => SEGMENT_OF_CODE.get(String(c))).find(Boolean) || SEGMENT_OF_INDUSTRY[industry] || null;

export const HEALTHTECH_DEFINITION = Object.freeze({
  id: 'healthtech', label: 'Healthtech (India)', sectors: ['Healthtech'],
  words: ['healthtech', 'health tech', 'telemedicine', 'teleconsultation', 'digital health', 'medtech', 'medical devices', 'medical device', 'diagnostics', 'healthcare', 'e-pharmacy', 'online pharmacy', 'hospital chain', 'hospital chains', 'ABDM', 'ABHA', 'Ayushman Bharat', 'eSanjeevani'],
  excludeWords: [],
  include: 'Companies that deliver or digitise healthcare in India: hospitals and clinics, diagnostics, medical devices, health software and AI, online doctors and pharmacies, mental health, home care, fitness and wellness, and biotech startups filed under Healthtech.',
  exclude: 'Listed drug makers and contract research firms, and general insurers. They are separate businesses, even when “healthcare” is in the name.',
});
// Headlines that carry a theme word but are not about the business: deaths, accidents, crime, exams, tips.
export const HEALTHTECH_NOISE = '\\b(?:die[sd]?|dead|deaths?|killed|accident|injured|arrest(?:ed|s)?|rape|murder|suicide|FIR|NEET|vacanc(?:y|ies)|recruitment|admit card|horoscope|stocks? to (?:watch|buy)|weight loss tips|bulk deals?|are creating a new|home remed(?:y|ies))\\b';
/** The words the report prints in place of the Defence report's. */
export const HEALTHTECH_REPORT = Object.freeze({
  exitsOf: 'Indian healthcare & healthtech companies',
  marketTitle: 'India’s health market', marketSub: 'National Health Accounts · Health Ministry · IRDAI · World Bank · Tracxn',
  listedSub: 'Hospitals, diagnostics, devices, health IT, pharmacy and insurance services on NSE and BSE',
  listedTile: 'hospitals, labs, devices, health IT, pharmacy, insurance services',
  notInTheme: 'Not healthtech',
});
