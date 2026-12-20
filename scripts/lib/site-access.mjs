// Whether a site lets this program read a URL, decided by the site's own answers and nothing else.
//
// The owner's rule (20 Dec 2026): "If a site refuses or forbids programs, do not read it directly."
// So a collector asks the site's robots file first and keeps the answer for the run:
//   - robots 200: its rules for our user agent (or `*`) decide, longest match wins (RFC 9309);
//   - robots 404 / 410: the site publishes no rules, so reading is allowed;
//   - robots 401 / 403: the site refuses this program at the door. RFC 9309 would allow a crawler
//     here, but a site that answers our honest name with "Access Denied" on its robots file is
//     refusing programs, and the owner's rule is stricter than the RFC;
//   - robots 429 / 5xx / network failure: unknown. Nothing is read this run and nothing is called
//     refused: the work stays pending and is asked again next run.
// A content read answering 401 / 403 is the same refusal, learnt one request later; `refuse()`
// records it so the rest of that host is not asked in the same run.
//
// Nothing here works around an answer: no other user agent, no browser headers, no retry of a 403.

const RECHECK_REFUSED_MS = 7 * 86400000;

/** Parse a robots file into groups of { agents, rules: [{ allow, pattern }] }. */
export function parseRobots(text) {
  const groups = [];
  let current = null, lastWasAgent = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const field = match[1].toLowerCase(), value = match[2].trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) groups.push(current = { agents: [], rules: [] });
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current || (field !== 'allow' && field !== 'disallow')) continue;
    // An empty Disallow allows everything; it adds no rule.
    if (field === 'disallow' && !value) continue;
    current.rules.push({ allow: field === 'allow', pattern: value });
  }
  return groups;
}

function patternMatches(pattern, path) {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path);
}

/** RFC 9309: the most specific group for the agent, then the longest matching rule; Allow wins ties. */
export function robotsAllows(text, userAgent, pathWithQuery) {
  const groups = parseRobots(text);
  const product = String(userAgent || '').split('/')[0].trim().toLowerCase();
  const named = groups.filter(group => group.agents.some(agent => agent !== '*' && product && product.startsWith(agent)));
  const chosen = named.length ? named : groups.filter(group => group.agents.includes('*'));
  const rules = chosen.flatMap(group => group.rules);
  let best = null;
  for (const rule of rules) {
    if (!patternMatches(rule.pattern, pathWithQuery)) continue;
    const length = rule.pattern.replace(/\*|\$$/g, '').length;
    if (!best || length > best.length || (length === best.length && rule.allow && !best.allow)) best = { ...rule, length };
  }
  return !best || best.allow;
}

/**
 * One checker per run. `saved` is the persisted `sites` map ({ [host]: { status, reason, ... } });
 * a host refused within the last week is not asked again until the week is up, and then only its
 * robots file is asked. A path its robots file disallowed is kept under `disallowed` ({ path: at })
 * and is not asked about again for the same week.
 */
export function siteAccess({ fetcher = fetch, userAgent, saved = {}, at = new Date().toISOString(), now = Date.now(), timeoutMs = 15000 } = {}) {
  const sites = structuredClone(saved || {});
  const robots = new Map();

  async function robotsFor(origin, host) {
    if (robots.has(host)) return robots.get(host);
    const pending = (async () => {
      const previous = sites[host];
      if (previous?.status === 'refused' && now - Date.parse(previous.lastAttemptAt || 0) < RECHECK_REFUSED_MS)
        return { status: 'refused', reason: previous.reason, httpStatus: previous.httpStatus ?? null, carried: true };
      let res;
      try {
        res = await fetcher(`${origin}/robots.txt`, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs),
          headers: { 'User-Agent': userAgent } });
      } catch {
        return { status: 'unknown', reason: 'robots-unreachable' };
      }
      if (res.status === 404 || res.status === 410) return { status: 'allowed', reason: 'no-robots-file', text: '' };
      if (res.status === 401 || res.status === 403) return { status: 'refused', reason: 'robots-forbidden', httpStatus: res.status };
      if (!res.ok) return { status: 'unknown', reason: `robots-http-${res.status}`, httpStatus: res.status };
      // The body can still fail after good headers (a reset or a timeout mid-file): that is an
      // unknown answer, asked again next run, never a refusal and never a crash of the whole walk.
      let text;
      try { text = (await res.text()).slice(0, 512 * 1024); }
      catch { return { status: 'unknown', reason: 'robots-unreadable' }; }
      return { status: 'allowed', reason: 'robots-read', text };
    })();
    robots.set(host, pending);
    const answer = await pending;
    if (!answer.carried) {
      sites[host] = answer.status === 'refused'
        ? { status: 'refused', reason: answer.reason, httpStatus: answer.httpStatus ?? null, lastAttemptAt: at, url: `${origin}/robots.txt` }
        : answer.status === 'allowed'
          ? { status: 'allowed', reason: answer.reason, httpStatus: null, lastAttemptAt: at, lastSuccessAt: at,
            ...(sites[host]?.disallowed ? { disallowed: sites[host].disallowed } : {}) }
          : { ...sites[host], status: sites[host]?.status === 'refused' ? 'refused' : 'unknown', reason: answer.reason, lastAttemptAt: at };
    }
    return answer;
  }

  return {
    /** { ok: true } to read; otherwise { ok: false, status: 'refused' | 'unknown', reason }. */
    async check(url) {
      const target = new URL(url), host = target.hostname.toLowerCase(), path = `${target.pathname}${target.search}`;
      // A path the robots file disallowed stays refused for the week, like a refusing site: nothing,
      // not even the robots file, is asked for it again until then.
      const disallowedAt = sites[host]?.disallowed?.[path];
      if (disallowedAt && now - Date.parse(disallowedAt) < RECHECK_REFUSED_MS)
        return { ok: false, status: 'refused', reason: 'robots-disallow', asked: false };
      const answer = await robotsFor(target.origin, host);
      // `asked` is false when the refusal was carried from an earlier run and nothing was requested.
      if (answer.status === 'refused') return { ok: false, status: 'refused', reason: answer.reason, httpStatus: answer.httpStatus ?? null, asked: !answer.carried };
      if (answer.status !== 'allowed') return { ok: false, status: 'unknown', reason: answer.reason, asked: true };
      const entry = sites[host];
      if (!robotsAllows(answer.text, userAgent, path)) {
        if (entry) entry.disallowed = { ...(entry.disallowed || {}), [path]: at };
        return { ok: false, status: 'refused', reason: 'robots-disallow', asked: true };
      }
      if (entry?.disallowed?.[path]) {
        const { [path]: _lifted, ...rest } = entry.disallowed;
        if (Object.keys(rest).length) entry.disallowed = rest; else delete entry.disallowed;
      }
      return { ok: true };
    },
    /** A content read answered 401/403: the host refuses this program for the rest of the run. */
    refuse(url, httpStatus) {
      const target = new URL(url), host = target.hostname.toLowerCase();
      const answer = { status: 'refused', reason: `http-${httpStatus}`, httpStatus };
      robots.set(host, Promise.resolve(answer));
      sites[host] = { status: 'refused', reason: answer.reason, httpStatus, lastAttemptAt: at, url: target.href };
    },
    sites: () => sites,
  };
}
