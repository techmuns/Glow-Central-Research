// NSE SOMETIMES ANSWERS A GITHUB RUNNER WITH A WEB PAGE INSTEAD OF DATA (December 2026).
// The shareholding index, the corporate-actions file and the bulk/block CSV export each came back
// as an HTML page on some runs while the same request from elsewhere returned the data, and the run
// six hours later read it. A page is not an answer, so it is asked again after a short wait; if the
// last try is still a page, the caller's own check rejects it exactly as before and keeps the last
// good data. Only for sources whose real answer is never HTML (JSON and CSV), never for a filing
// that is itself an HTML document.
export const PAGE_ATTEMPTS = 3;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const looksLikeWebPage = (text) => {
  const head = String(text || '').slice(0, 2000);
  return /^\s*</.test(head) && /<(?:!doctype\s+html|html|head|body)\b/i.test(head);
};
export async function askAgainOnWebPage(read, url, { attempts = PAGE_ATTEMPTS, sleep = defaultSleep, waitMs = 5000, log = () => {} } = {}) {
  for (let attempt = 1; ; attempt++) {
    const text = await read(url);
    if (!looksLikeWebPage(text) || attempt >= attempts) return text;
    log(`answered a web page instead of data; asking again (${attempt + 1} of ${attempts})`);
    await sleep(attempt * waitMs);
  }
}
