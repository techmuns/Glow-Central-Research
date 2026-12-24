// THE CON-CALL TRANSCRIPT READER — one fixed object (call-reading:v1) on the provisioned CaptureRegistry
// class. GLOW-OWNED. It is AI Read's store (announcement-read-store.mjs) with its own spec, so every
// guarantee there holds here: a reading is filed under the DOCUMENT it was read from, two readers asking at
// once pay once, the attempt is reserved before any I/O, and only exchange documents are fetched.
//
// A company files about four transcripts a year, so each company costs about four readings a year however
// many people open it. The daily limit bounds a bad day, not normal use.
import { AnnouncementReadStore } from './announcement-read-store.mjs';
import { CALL_READING_VERSION, CALL_READING_INSTRUCTIONS, callRequest, callContext, parseCallReading } from '../public/js/data/call-reading-shared.js';

export const CALL_READING_OBJECT = 'call-reading:v1';
export const CALL_READING_DAILY_LIMIT = 60;
export const CALL_READING_SPEC = Object.freeze({
  version: `call-${CALL_READING_VERSION}`, instructions: CALL_READING_INSTRUCTIONS, request: callRequest, context: callContext, parse: parseCallReading, progress: null,
  // A 20-page transcript and a full answer take far longer than one filing (AI Read allows 75 s / 1,800 tokens).
  // The whole report leans on this reading, so it is read by the stronger model, which thinks before it answers:
  // the room holds both, and the browser waits a little longer than this (data/call-reading.js).
  strong: true, dailyLimit: CALL_READING_DAILY_LIMIT, maxTokens: 32_000, timeoutMs: 280_000, heartbeatMs: 10_000, maxTextChars: 60_000,
});

export class CallReadingStore extends AnnouncementReadStore {
  constructor(storage, env = {}, options = {}) { super(storage, env, { ...options, spec: CALL_READING_SPEC }); }
}
