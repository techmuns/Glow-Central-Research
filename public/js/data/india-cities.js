// GLOW-OWNED (founder, 9 Dec 2026): where a private company is based, for the theme report's map and
// "Top cities". Pure, shared by the theme builder (scripts/build-theme-tracker.mjs) and the browser.
//
// A city is READ, never guessed: only from a funding headline that says where the company is based
// ("Hyderabad defence startup …", "Bengaluru-based …", "based in Pune"), and the headline travels with
// it. A city a headline merely mentions ("to set up a plant in Nagpur") is not a base and is not read.
// The coordinates place a dot on the report's map; they are the city's own, not the company's address.

export const INDIA_CITIES = Object.freeze([
  ['Bengaluru', 12.97, 77.59, ['Bangalore']], ['Mumbai', 19.08, 72.88, ['Bombay', 'Navi Mumbai', 'Thane']], ['Delhi', 28.61, 77.21, ['New Delhi']],
  ['Gurugram', 28.46, 77.03, ['Gurgaon']], ['Noida', 28.54, 77.39, ['Greater Noida']], ['Hyderabad', 17.39, 78.49, ['Secunderabad']],
  ['Chennai', 13.08, 80.27, ['Madras']], ['Pune', 18.52, 73.86, []], ['Kolkata', 22.57, 88.36, ['Calcutta']], ['Ahmedabad', 23.02, 72.57, []],
  ['Jaipur', 26.91, 75.79, []], ['Jalgaon', 21.01, 75.56, []], ['Kochi', 9.93, 76.27, ['Cochin']], ['Thiruvananthapuram', 8.52, 76.94, ['Trivandrum']], ['Coimbatore', 11.02, 76.96, []],
  ['Indore', 22.72, 75.86, []], ['Bhopal', 23.26, 77.41, []], ['Lucknow', 26.85, 80.95, []], ['Kanpur', 26.45, 80.33, []],
  ['Chandigarh', 30.73, 76.78, ['Mohali', 'Panchkula']], ['Nagpur', 21.15, 79.09, []], ['Surat', 21.17, 72.83, []], ['Vadodara', 22.31, 73.18, ['Baroda']],
  ['Visakhapatnam', 17.69, 83.22, ['Vizag']], ['Bhubaneswar', 20.30, 85.82, []], ['Guwahati', 26.14, 91.74, []], ['Mysuru', 12.30, 76.64, ['Mysore']],
  ['Mangaluru', 12.91, 74.86, ['Mangalore']], ['Goa', 15.49, 73.83, ['Panaji']], ['Dehradun', 30.32, 78.03, []], ['Patna', 25.59, 85.14, []],
  ['Ranchi', 23.34, 85.31, []], ['Raipur', 21.25, 81.63, []], ['Nashik', 20.00, 73.79, []], ['Madurai', 9.93, 78.12, []],
  ['Tiruchirappalli', 10.79, 78.70, ['Trichy']], ['Hubballi', 15.36, 75.12, ['Hubli']], ['Belagavi', 15.85, 74.50, ['Belgaum']], ['Gandhinagar', 23.22, 72.65, []],
  ['Rajkot', 22.30, 70.80, []], ['Ludhiana', 30.90, 75.86, []], ['Amritsar', 31.63, 74.87, []], ['Kozhikode', 11.26, 75.78, ['Calicut']],
  ['Vijayawada', 16.51, 80.65, []], ['Jodhpur', 26.24, 73.02, []], ['Varanasi', 25.32, 82.97, []], ['Ghaziabad', 28.67, 77.45, []], ['Faridabad', 28.41, 77.32, []],
  ['Thanjavur', 10.79, 79.14, ['Tanjore']], ['Hosur', 12.74, 77.83, []], ['Salem', 11.66, 78.15, []], ['Tirupati', 13.63, 79.42, []],
  ['Puducherry', 11.94, 79.81, ['Pondicherry']], ['Agra', 27.18, 78.01, []], ['Meerut', 28.98, 77.71, []], ['Prayagraj', 25.44, 81.85, ['Allahabad']],
  ['Gwalior', 26.22, 78.18, []], ['Jabalpur', 23.18, 79.95, []], ['Jamshedpur', 22.80, 86.20, []], ['Udaipur', 24.58, 73.71, []],
  ['Jammu', 32.73, 74.86, []], ['Srinagar', 34.08, 74.80, []], ['Shimla', 31.10, 77.17, []], ['Kolhapur', 16.70, 74.24, []],
  ['Chhatrapati Sambhajinagar', 19.88, 75.34, ['Aurangabad']], ['Bhilai', 21.21, 81.38, []], ['Manesar', 28.36, 76.94, []],
].map(([name, lat, lon, aliases]) => Object.freeze({ name, lat, lon, aliases: Object.freeze(aliases) })));

const BY_WORD = new Map(INDIA_CITIES.flatMap((c) => [c.name, ...c.aliases].map((w) => [w.toLowerCase(), c])));
const WORDS = [...BY_WORD.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
// "Hyderabad-based", "Bengaluru based", "Pune-headquartered", "based in Chennai", "headquartered in Noida",
// and a headline that OPENS with the city before a company word ("Hyderabad defence startup Apollyon …").
const BASED = new RegExp(`\\b(${WORDS})[-\\s]+(?:based|headquartered|HQ'd)\\b|\\b(?:based|headquartered)\\s+(?:out\\s+of|in)\\s+(${WORDS})\\b|^\\s*(${WORDS})(?:['’]s)?\\s+(?:[a-z-]+\\s+){0,2}(?:start-?ups?|firms?|company|companies|maker|manufacturer|venture)\\b`, 'i');

export const cityByName = (name) => BY_WORD.get(String(name || '').toLowerCase()) || null;

/** The Indian city a free-text place names ("Bangalore, India", "Noida, Uttar Pradesh"), or null. A state
 *  or a country alone ("Telangana", "India") names no city and returns null — it cannot go on a map. */
export function cityInText(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  return cityByName(t.split(/[,(/]/)[0].trim())
    || INDIA_CITIES.find((c) => [c.name, ...c.aliases].some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t))) || null;
}

/** The city a headline says a company is based in, or null. Returns the canonical city. */
export function cityFromHeadline(title) {
  const m = BASED.exec(String(title || ''));
  if (!m) return null;
  return cityByName(m[1] || m[2] || m[3]);
}
