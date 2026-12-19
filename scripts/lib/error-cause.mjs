// A FAILED JOB HAS TO SAY WHY, WITHOUT SAYING ANYTHING SECRET (19 December 2026).
// Two collectors caught every error and printed one fixed word — "collection interrupted",
// "inventory" — so 40 red runs in a row carried no cause at all. This prints the error's name, its
// code, the first line of its message with every address and anything that looks like a token or a
// password removed, and the line of this repository's code it came from. Never the error object
// itself: a fetch error can carry the request's headers.
export function errorCause(error) {
  const name = String(error?.name || 'Error').replace(/[^\w.-]/g, '').slice(0, 40) || 'Error';
  const code = error?.code !== undefined ? String(error.code).replace(/[^\w.-]/g, '').slice(0, 40) : '';
  const message = String(error?.message || '').split('\n')[0]
    .replace(/\bhttps?:\/\/\S+/gi, '[address]')
    .replace(/\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, '[redacted]')
    .replace(/\b(?:bearer|token|key|secret|password)\s*[:=]?\s*\S+/gi, '[redacted]')
    .replace(/[A-Za-z0-9+/_=-]{32,}/g, '[redacted]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200);
  const frame = String(error?.stack || '').split('\n').map((line) => /\/((?:scripts|worker|public)\/[\w./-]+\.m?js):(\d+)/.exec(line)).find(Boolean);
  return `${name}${code ? ` (${code})` : ''}${message ? `: ${message}` : ''}${frame ? ` at ${frame[1]}:${frame[2]}` : ''}`;
}
