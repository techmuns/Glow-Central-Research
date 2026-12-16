#!/usr/bin/env python3
"""Read only @researchreportss using a user-authorized MTProto session.
No joins, sent messages, read receipts or contact reads.

A9 — broker research PDFs: the ONE attachment this reads is the PDF a broker RESEARCH post carries
(scripts/lib/broker_pdf.is_broker_document), and it keeps only the few figures the broker printed —
revenue growth, EPS, target, rating — never the PDF's prose and never the file itself. Each is read
once (retained across runs) and a bounded number per run, so A5.2's broker table fills those columns.
Everything else is still metadata only — the file name and size, no download.
"""
import asyncio
import json
import os
import sys
from datetime import datetime, timezone, timedelta
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / 'lib'))
from broker_pdf import FIGURES_VERSION, extract_broker_figures, is_broker_document, multi_company_post  # noqa: E402

# A9 multi-channel — the REVIEWED set of broker research channels this collector may read, and nothing
# else: a mis-set env var cannot point it at an arbitrary chat. `researchreportss` is the original
# archive (public/data/telegram-posts.json, read by Public Chatter etc.); the others are broker-research
# sources read into their OWN capture and fed only to the broker-reports table. Each run reads ONE
# channel (TELEGRAM_CHANNEL) into its own TELEGRAM_OUT; the workflow runs the collector once per channel.
ALLOWED_CHANNELS = {'researchreportss', 'equityresearchreportsbymwiz', 'equity_reports'}
CHANNEL = os.environ.get('TELEGRAM_CHANNEL', 'researchreportss').lstrip('@').lower()


def require_reviewed_channel(name=None):
    name = (name or CHANNEL)
    if name not in ALLOWED_CHANNELS:
        raise ValueError(f'Refusing an unreviewed Telegram channel: {name!r}')
    return name
# At most this many broker PDFs are read per run; the rest are read on later runs. Keeps one run short
# and polite to Telegram, and a run never re-reads a PDF it already read (figures are retained).
BROKER_PDF_PER_RUN = int(os.environ.get('TELEGRAM_BROKER_PDF_PER_RUN', '20'))
BROKER_PDF_MAX_BYTES = 8_000_000
# G6 — the figures schema grew a FORWARD EPS series/CAGR (broker_pdf.figuresVersion). A report read
# before that was captured carries the broker's own forward EPS inside a PDF we already downloaded but
# only scalar-read, so it is worth ONE re-read to pull the series out — a legitimate exception to "never
# downloaded twice" (we need MORE from the same file, not the figures we already have). A SEPARATE, small
# per-run budget backfills these so it never starves the new-report reads above, and once a report is at
# the current version it is never re-read again — the backfill is one-time and self-limiting.
BROKER_FIGURES_VERSION = FIGURES_VERSION
BROKER_PDF_REREAD_PER_RUN = int(os.environ.get('TELEGRAM_BROKER_PDF_REREAD_PER_RUN', '24'))
# G6 (8 Dec 2026) — the reads above only see the messages a run iterates (the newest ~100, a forward
# catch-up and the one-time history walk), so a report that arrived in a burst, or one read before the
# EPS table reader existed, was never (re-)read again: 866 of 8,149 broker PDFs had been read, and 3
# carried a forward EPS series. This catch-up fetches exactly those reports BY ID — recent ones only, the
# broker table's window plus a margin — newest first, on its own budget, after the head is verified.
BROKER_CATCHUP_DAYS = int(os.environ.get('TELEGRAM_BROKER_CATCHUP_DAYS', '45'))
BROKER_PDF_CATCHUP_PER_RUN = int(os.environ.get('TELEGRAM_BROKER_PDF_CATCHUP_PER_RUN', '30'))
BROKER_CATCHUP_SECONDS = 180


def broker_catchup_ids(posts, now, limit=None):
    """Ids of recent broker reports whose PDF still needs a first read or a forward-EPS re-read, newest
    first, at most `limit`. Pure, so the selection is tested without Telegram."""
    limit = BROKER_PDF_CATCHUP_PER_RUN if limit is None else limit
    since = now - timedelta(days=BROKER_CATCHUP_DAYS)
    due = []
    for post in posts.values():
        try:
            at = datetime.fromisoformat(str(post.get('publishedAt') or '').replace('Z', '+00:00'))
        except ValueError:
            continue
        if at < since or not is_broker_document(post):
            continue
        if post.get('brokerFigures') is None or _needs_figures_backfill(post):
            due.append(post['id'])
    return sorted(due, reverse=True)[:max(0, limit)]


def _needs_figures_backfill(post):
    """A broker report already read, but at a figures version older than the current one — a PDF whose
    forward EPS we have not pulled yet. The empty-dict 'too large to read' marker is left alone."""
    figures = post.get('brokerFigures')
    if not isinstance(figures, dict) or not figures:
        return False
    version = int(figures.get('figuresVersion') or 0)
    if version >= BROKER_FIGURES_VERSION:
        return False
    # Version 5 only adds per-company figures inside a MULTI-COMPANY PDF (a morning note, a sector review),
    # so a report read at version 4 is downloaded again only when its post names several companies.
    if version >= 4:
        return multi_company_post(post) and is_broker_document(post)
    # Version 4 only reads more tables (a long single-company initiation), so a report that already
    # yielded its forward EPS at version 3 has nothing more to give and is not downloaded again.
    if version >= 3 and figures.get('epsSeries') and not multi_company_post(post):
        return False
    return is_broker_document(post)

def stamp(value=None):
    return (value or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')

def safety_after_error(error, previous=None, now=None):
    now = now or datetime.now(timezone.utc)
    name = type(error).__name__
    failures = min(12, int((previous or {}).get('failures', 0)) + 1)
    if 'Flood' in name or 'SlowModeWait' in name:
        seconds = getattr(error, 'seconds', None)
        if isinstance(seconds, int) and 0 <= seconds <= 2147483647:
            return {'paused': False, 'reason': 'rate-limit', 'failures': failures,
                    'nextAttemptAt': stamp(now + timedelta(seconds=seconds + 60))}
        return {'paused': True, 'reason': 'account-attention', 'failures': failures}
    if getattr(error, 'code', None) in (401, 403) or name in {'AuthKeyDuplicatedError', 'AuthKeyUnregisteredError', 'AuthKeyInvalidError',
                'SessionRevokedError', 'SessionExpiredError', 'UserDeactivatedError',
                'UserDeactivatedBanError', 'PhoneNumberBannedError', 'ApiIdInvalidError',
                'ChannelPrivateError', 'ChatAdminRequiredError', 'UsernameInvalidError',
                'UsernameNotOccupiedError', 'BotMethodInvalidError', 'FrozenMethodInvalidError',
                'UserRestrictedError', 'ValueError'}:
        return {'paused': True, 'reason': 'account-attention', 'failures': failures}
    return {'paused': False, 'reason': 'connection', 'failures': failures,
            'nextAttemptAt': stamp(now + timedelta(minutes=min(360, 15 * 2 ** (failures - 1))))}

def held_capture(prior, now=None):
    now = now or datetime.now(timezone.utc)
    safety = prior.get('apiSafety') or {}
    until = safety.get('nextAttemptAt')
    held = bool(safety.get('paused'))
    if until:
        try:
            held = held or datetime.fromisoformat(until.replace('Z', '+00:00')) > now
        except (ValueError, TypeError):
            held = True  # Malformed safety state is not permission to contact Telegram.
    if not held:
        return None
    return {**prior, 'latestVerifiedAt': None,
            'lastRun': {'at': stamp(now), 'status': 'failed', 'error': 'Account collection paused'}}

def normalize(message, old=None):
    old = old or {}
    text = getattr(message, 'message', None) or None
    file = getattr(message, 'file', None)
    attachments = []
    if file and getattr(file, 'name', None):
        attachments = [{'type': 'document', 'name': file.name,
                        'size': f'{file.size} bytes' if file.size is not None else None}]
    media = 'photo' if getattr(message, 'photo', None) else 'video' if getattr(message, 'video', None) else 'document' if getattr(message, 'document', None) else None
    post = {'id': message.id, 'text': text, 'publishedAt': stamp(message.date),
            'editedAt': stamp(message.edit_date) if getattr(message, 'edit_date', None) else None,
            'url': f'https://t.me/{CHANNEL}/{message.id}', 'firstSeenAt': old.get('firstSeenAt') or stamp(),
            'attachments': attachments, 'mediaType': media,
            'contentStatus': 'available' if text or attachments or media in ('photo', 'video') else 'telegram-only'}
    # A read PDF's figures are kept across runs, so a report is never downloaded twice. An edit that
    # changes the post text drops them, so an amended report is re-read.
    if old.get('brokerFigures') is not None and old.get('text') == text:
        post['brokerFigures'] = old['brokerFigures']
    return post


async def read_broker_figures(client, message, post):
    """Read a broker report's PDF once and attach its figures. Returns True if a read was spent.

    A download failure returns False (retry next run); a readable PDF with no stated figures still
    counts as read (an empty-valued figures dict), so an unreadable scan is not retried forever.
    """
    if post.get('brokerFigures') is not None or not is_broker_document(post):
        return False
    try:
        file = getattr(message, 'file', None)
        if file and file.size and file.size > BROKER_PDF_MAX_BYTES:
            post['brokerFigures'] = {}          # too large to read; recorded so it is not retried
            return True
        buffer = BytesIO()
        await client.download_media(message, file=buffer)
        post['brokerFigures'] = extract_broker_figures(buffer.getvalue())
        return True
    except Exception:
        return False                             # transient download failure — read again next run


async def reread_broker_figures(client, message, post):
    """G6 one-time backfill: re-read an already-read PDF to pull its forward EPS. Returns True if a read
    was spent. The fresh figures are MERGED over the old (a scalar the old read caught but a fresh pass
    misses is kept), and the version is stamped so the report is never re-read again. A download failure
    leaves the old figures untouched and returns False (tried again next run)."""
    try:
        file = getattr(message, 'file', None)
        if file and file.size and file.size > BROKER_PDF_MAX_BYTES:
            post['brokerFigures'] = {**post['brokerFigures'], 'figuresVersion': BROKER_FIGURES_VERSION}
            return True                          # too large now too; stamp so it is not retried
        buffer = BytesIO()
        await client.download_media(message, file=buffer)
        fresh = extract_broker_figures(buffer.getvalue())
        merged = dict(post.get('brokerFigures') or {})
        for k, v in fresh.items():
            if v is not None or k == 'figuresVersion':
                merged[k] = v
        post['brokerFigures'] = merged
        return True
    except Exception:
        return False


async def collect(client, entity, prior, history_limit=180, forward_limit=300, now=lambda: datetime.now(timezone.utc)):
    held = held_capture(prior, now())
    if held:
        return held
    if not 0 <= history_limit <= 200 or not 1 <= forward_limit <= 300:
        raise ValueError('API collection exceeds the conservative per-run limit')
    # A public broadcast channel, or a public megagroup (e.g. Equity_Reports) — both are read-only to us.
    if getattr(entity, 'username', '').lower() != CHANNEL or not (getattr(entity, 'broadcast', False) or getattr(entity, 'megagroup', False)):
        raise ValueError('Configured source is not the expected public channel or group')
    posts = {p['id']: p for p in prior.get('posts', [])}
    before = dict(posts)
    api = dict(prior.get('apiState') or {})
    latest_verified = None
    history_done = api.get('historyComplete', False)
    history_offset = api.get('historyOffsetId', 0)
    synced = api.get('newestSyncedId', 0)
    count = 0
    broker_budget = BROKER_PDF_PER_RUN
    reread_budget = BROKER_PDF_REREAD_PER_RUN
    failure = None
    safety = None
    async def keep(m):
        nonlocal count, broker_budget, reread_budget
        if not isinstance(m.id, int) or m.id <= 0 or not getattr(m, 'date', None):
            raise ValueError('Telegram returned an invalid message')
        post = normalize(m, posts.get(m.id))
        posts[m.id] = post
        count += 1
        # A9: read this broker report's PDF figures once, up to the per-run budget.
        if broker_budget > 0 and await read_broker_figures(client, m, post):
            broker_budget -= 1
        # G6: one-time backfill of forward EPS on an already-read report, on its own small budget.
        elif reread_budget > 0 and _needs_figures_backfill(post) and await reread_broker_figures(client, m, post):
            reread_budget -= 1
    async def catch_up_broker_pdfs():
        ids = broker_catchup_ids(posts, now())
        if not ids:
            return
        found = await client.get_messages(entity, ids=ids)
        found = list(found or [])
        returned = {getattr(m, 'id', None) for m in found if m is not None}
        for wanted in ids:
            # Telegram answers None for a deleted or inaccessible message. Record it as unavailable (any
            # earlier figures kept, the current version stamped) so it cannot hold the queue for ever.
            if wanted not in returned and wanted in posts:
                held = posts[wanted].get('brokerFigures') or {}
                posts[wanted]['brokerFigures'] = {**held, 'figuresVersion': BROKER_FIGURES_VERSION, 'unavailable': True}
        for message in found:
            if message is None or not isinstance(getattr(message, 'id', None), int) or message.id not in posts:
                continue
            # Normalise first, exactly as keep() does: an edited post gets its new text and attachment,
            # and figures read from the old text are dropped, so a replacement PDF is never filed under
            # the company the earlier text named.
            post = normalize(message, posts.get(message.id))
            posts[message.id] = post
            if not is_broker_document(post):
                continue
            if post.get('brokerFigures') is None:
                await read_broker_figures(client, message, post)
            elif _needs_figures_backfill(post):
                await reread_broker_figures(client, message, post)
    async def read():
        nonlocal latest_verified, history_done, history_offset, synced
        # Always ask Telegram for the actual head, including on quiet weekends.
        recent = await client.get_messages(entity, limit=100)
        if not recent:
            raise ValueError('Telegram returned empty history; archive retained')
        for message in recent:
            await keep(message)
        newest = max(m.id for m in recent)
        if not synced:
            # First API connection establishes the head; independent history starts at the top.
            synced = newest
        elif synced < newest:
            # Oldest-first catch-up advances only through messages actually read. A burst larger
            # than the run limit (or a flood wait mid-page) cannot skip the middle on the next run.
            async for message in client.iter_messages(entity, min_id=synced, max_id=newest + 1,
                                                       reverse=True, limit=forward_limit, wait_time=2):
                await keep(message)
                synced = max(synced, message.id)
        if synced >= newest:
            latest_verified = stamp(now())
        if latest_verified:
            try:
                # Its own time box: a slow PDF catch-up ends early (work so far is kept, the rest is
                # read next run) and never turns a verified head read into a failed run.
                await asyncio.wait_for(catch_up_broker_pdfs(), timeout=BROKER_CATCHUP_SECONDS)
            except asyncio.TimeoutError:
                pass
        if history_limit and not history_done and latest_verified:
            received = 0
            async for message in client.iter_messages(entity, offset_id=history_offset, limit=history_limit, wait_time=2):
                await keep(message)
                history_offset = message.id
                received += 1
            history_done = received < history_limit
    try:
        await asyncio.wait_for(read(), timeout=500)
    except Exception as error:
        # Log the class only: RPC exception strings/session objects can contain account details.
        failure = type(error).__name__
        safety = safety_after_error(error, prior.get('apiSafety'), now())
    at = stamp(now())
    rows = sorted(posts.values(), key=lambda p: p['id'], reverse=True)
    status = 'failed' if failure else 'ok' if latest_verified else 'partial'
    result = {**prior, 'schemaVersion': 2, 'source': 'Telegram API', 'channel': CHANNEL,
              'channelUrl': f'https://t.me/{CHANNEL}', 'route': 'mtproto', 'publishesTime': True,
              'headId': rows[0]['id'] if rows else 0, 'posts': rows,
              'capturedAt': at if before != posts else prior.get('capturedAt'),
              'lastCheckedAt': latest_verified or prior.get('lastCheckedAt'),
              'latestVerifiedAt': latest_verified,
              'historyNextId': max(0, history_offset - 1), 'historyComplete': history_done,
              'apiSafety': safety or {'paused': False, 'reason': 'cooldown', 'failures': 0,
                                         'nextAttemptAt': stamp(now() + timedelta(minutes=5))},
              'retryIds': [], 'apiState': {'newestSyncedId': synced, 'historyOffsetId': history_offset, 'historyComplete': history_done},
              'lastRun': {'at': at, 'status': status, 'posts': count, 'error': failure}}
    return result

def write_atomic(path, value):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False) + '\n')
    tmp.replace(path)

async def main():
    path = Path(os.environ.get('TELEGRAM_OUT', 'public/data/telegram-posts.json'))
    prior = json.loads(path.read_text())
    if prior.get('channel') != CHANNEL or not isinstance(prior.get('posts'), list):
        raise ValueError('Invalid existing public archive')
    safety = prior.get('apiSafety') or {}
    if os.environ.get('TELEGRAM_API_REVIEWED_RESUME') == '1' and safety.get('paused') and safety.get('reason') == 'account-attention':
        # Operator review can clear an account pause, never shorten a server-mandated wait.
        prior = {**prior, 'apiSafety': None}
    held = held_capture(prior)
    if held:
        write_atomic(path, held)
        print('Telegram account collection is paused; no connection attempted.')
        return 0
    client = None
    try:
        if os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('GITHUB_REF') != 'refs/heads/main':
            raise ValueError('Account collection is restricted to main')
        require_reviewed_channel()  # refuse any channel not on the reviewed allow-list
        limit = int(os.environ.get('TELEGRAM_BACKFILL', '180'))
        if not 0 <= limit <= 200:
            raise ValueError('Invalid history limit')
        from telethon import TelegramClient
        from telethon.sessions import StringSession
        credentials = json.loads(os.environ['TELEGRAM_CREDENTIALS'])
        client = TelegramClient(StringSession(credentials['session']), int(credentials['api_id']), credentials['api_hash'],
                                flood_sleep_threshold=0, request_retries=0, connection_retries=1, auto_reconnect=False,
                                timeout=20, receive_updates=False)
        await client.connect()
        if not await client.is_user_authorized():
            raise ValueError('Telegram session requires reconnecting')
        entity = await client.get_entity(CHANNEL)
        result = await asyncio.wait_for(collect(client, entity, prior, limit), timeout=540)
        write_atomic(path, result)
        print(f"Telegram API: {len(result['posts'])} public posts retained; {result['lastRun']['status']}.")
        return 1 if result['lastRun']['status'] == 'failed' else 0
    except Exception as error:
        # Preserve the entire previous archive on connection/timeout errors.
        write_atomic(path, {**prior, 'latestVerifiedAt': None,
                           'apiSafety': safety_after_error(error, prior.get('apiSafety')),
                           'lastRun': {'at': stamp(), 'status': 'failed', 'error': type(error).__name__}})
        print(f'Telegram API connection failed ({type(error).__name__}); prior archive retained.')
        return 1
    finally:
        if client:
            await client.disconnect()

if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))
