import type { SourceAdapter, SourceTxn } from './index';
import { glToCategory } from './flowaccount-gl';

/**
 * FlowAccount Open API adapter.
 *
 * Pulls expense (purchase) documents from FlowAccount and hands them to the SAME
 * sync pipeline the sample adapter uses (dedupe → rule → AI → save → watermark).
 * Nothing downstream changes — we only implement `fetchTransactions`.
 *
 * Auth is OAuth 2.0 client-credentials (one client id/secret per FlowAccount
 * business), configured app-level in `.env`:
 *   FLOWACCOUNT_CLIENT_ID, FLOWACCOUNT_CLIENT_SECRET
 *   FLOWACCOUNT_SCOPE      (optional; sent only if set)
 *   FLOWACCOUNT_API_BASE   (optional; default https://openapi.flowaccount.com/v1)
 *   FLOWACCOUNT_DEBUG      (optional; "1" logs the first raw document so you can
 *                           confirm/adjust the field mapping against your account)
 *   FLOWACCOUNT_BACKFILL_FROM (optional; YYYY-MM-DD. On the FIRST sync only — when
 *                           there is no watermark yet — pull no further back than
 *                           this date. Defaults to BACKFILL_DEFAULT_DAYS ago so a
 *                           brand-new account with 17k+ documents can't try to
 *                           import its whole history in one request.)
 *
 * Docs: https://developers.flowaccount.com/api-reference
 *   POST /token     grant_type=client_credentials & scope=flowaccount-api → { access_token, expires_in }
 *   GET  /expenses  ?currentPage&pageSize   (Authorization: Bearer <token>)
 *                   Response: { data: { totalDocument, list: [ ...docs ] }, status, message, code }
 *                   list is ordered newest-first (documentSerial descending), so we
 *                   page from the top and stop once a whole page is older than the
 *                   watermark. Downstream dedupe (externalId + natural key) makes the
 *                   1-day overlap harmless.
 */

const API_BASE = (process.env.FLOWACCOUNT_API_BASE || 'https://openapi.flowaccount.com/v1').replace(/\/$/, '');
const PAGE_SIZE = 50;
const MAX_PAGES = 200; // hard stop so a bad response can't loop forever
const BACKFILL_DEFAULT_DAYS = 90; // first-ever sync window when no watermark & no override

// --- token cache (module-level; client_credentials is app-wide, not per-user) ---
let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  const clientId = process.env.FLOWACCOUNT_CLIENT_ID;
  const clientSecret = process.env.FLOWACCOUNT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      'FlowAccount is not configured — set FLOWACCOUNT_CLIENT_ID and FLOWACCOUNT_CLIENT_SECRET in .env',
    );
  }

  // Reuse a still-valid token (refresh 60s early to avoid edge expiry).
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }

  const form = new URLSearchParams();
  form.set('grant_type', 'client_credentials');
  if (process.env.FLOWACCOUNT_SCOPE) form.set('scope', process.env.FLOWACCOUNT_SCOPE);
  form.set('client_id', clientId);
  form.set('client_secret', clientSecret);

  const res = await fetch(`${API_BASE}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`FlowAccount token request failed (${res.status}) ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!json.access_token) {
    throw new Error(`FlowAccount token response had no access_token${json.error ? `: ${json.error}` : ''}`);
  }
  const ttlMs = (Number(json.expires_in) || 3600) * 1000;
  cachedToken = { value: json.access_token, expiresAt: Date.now() + ttlMs };
  return cachedToken.value;
}

// --- field-mapping helpers (FlowAccount field names vary by document type; be lenient) ---
function pickStr(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
}
function pickNum(obj: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && !Number.isNaN(v)) return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return 0;
}

/** Normalise whatever FlowAccount returns to a local YYYY-MM-DD (falls back to today). */
function toYMD(raw: string): string {
  if (!raw) return isoToday();
  // Plain ISO date already fine.
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return isoToday();
}

/** The debit GL account of the largest line item = the document's dominant classification. */
function dominantDebit(doc: Record<string, unknown>): { code: string; name: string } | null {
  const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
  let best: Record<string, unknown> | null = null;
  let bestAbs = -1;
  for (const it of items) {
    const abs = Math.abs(pickNum(it, 'total'));
    if (abs > bestAbs) {
      bestAbs = abs;
      best = it;
    }
  }
  if (!best) return null;
  const code = pickStr(best, 'debitCode');
  if (!code) return null;
  // debitNameLocal is like "53120 / ค่าน้ำมัน" — keep the human part after the slash.
  const rawName = pickStr(best, 'debitNameLocal', 'debitNameForeign');
  const name = rawName.includes('/') ? rawName.split('/').slice(1).join('/').trim() : rawName;
  return { code, name };
}

/** Map one FlowAccount expense document to the pipeline's SourceTxn shape. */
export function mapDocument(doc: Record<string, unknown>): SourceTxn | null {
  const id = pickStr(doc, 'id', 'recordId', 'documentId', 'documentSerial');
  const serial = pickStr(doc, 'documentSerial', 'documentSerialNumber');
  const date = toYMD(pickStr(doc, 'publishedOn', 'issuedDate', 'documentDate', 'recordDate'));

  // Contact/vendor may be flat or nested under `contact`.
  let vendor = pickStr(doc, 'contactName', 'vendorName', 'name');
  if (!vendor && doc.contact && typeof doc.contact === 'object') {
    vendor = pickStr(doc.contact as Record<string, unknown>, 'name', 'contactName');
  }
  if (!vendor) vendor = 'FlowAccount';

  const amount = pickNum(doc, 'grandTotal', 'totalAmount', 'netAmount', 'total');
  const vat = pickNum(doc, 'vatAmount', 'totalAmountVat', 'vat');
  const remark = pickStr(doc, 'remarks', 'remark', 'note');

  // A row with no id and no amount is not something we can dedupe or post — skip it.
  if (!id && amount === 0) return null;

  // GL account = the accountant's real classification; map it to our category.
  const gl = dominantDebit(doc);
  const category = glToCategory(gl?.code) ?? undefined;
  const glTag = gl ? `${gl.code} ${gl.name}`.trim() : '';

  return {
    externalId: `flowaccount:${id || `${date}:${serial || vendor}`}`,
    date,
    vendor,
    amount,
    vat: vat || undefined,
    // note carries the doc serial, the GL account (traceability), and any remark.
    note: [serial && `#${serial}`, glTag, remark].filter(Boolean).join(' · ') || undefined,
    category,
  };
}

function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function fetchExpensePage(token: string, page: number): Promise<Record<string, unknown>[]> {
  const url = `${API_BASE}/expenses?currentPage=${page}&pageSize=${PAGE_SIZE}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`FlowAccount /expenses failed (${res.status}) ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as unknown;
  // Response is wrapped ({ status, message, data: [...] }) or occasionally a bare array.
  const data =
    Array.isArray(json) ? json : ((json as { data?: unknown })?.data ?? []);
  const list = Array.isArray(data) ? data : (data as { list?: unknown[] })?.list ?? [];
  return (Array.isArray(list) ? list : []) as Record<string, unknown>[];
}

export const flowAccountSource: SourceAdapter = {
  key: 'flowaccount',
  label: 'FlowAccount',
  async fetchTransactions(since) {
    const token = await getAccessToken();

    // The date we won't pull past this run:
    //  - incremental run  → the watermark minus 1 day of overlap (dedupe absorbs it)
    //  - first-ever run    → FLOWACCOUNT_BACKFILL_FROM, else BACKFILL_DEFAULT_DAYS ago,
    //                        so a 17k-document account doesn't import everything at once.
    let cutoff: Date;
    if (since) {
      cutoff = new Date(since.getTime() - 24 * 60 * 60 * 1000);
    } else if (process.env.FLOWACCOUNT_BACKFILL_FROM) {
      cutoff = new Date(process.env.FLOWACCOUNT_BACKFILL_FROM + 'T00:00:00');
    } else {
      cutoff = new Date(Date.now() - BACKFILL_DEFAULT_DAYS * 24 * 60 * 60 * 1000);
    }

    const out: SourceTxn[] = [];
    let debugged = false;

    for (let page = 1; page <= MAX_PAGES; page++) {
      const docs = await fetchExpensePage(token, page);
      if (docs.length === 0) break;

      if (!debugged && process.env.FLOWACCOUNT_DEBUG === '1') {
        // Helps you confirm the field mapping against a real account, then remove.
        console.log('[flowaccount] sample raw document:', JSON.stringify(docs[0]).slice(0, 800));
        debugged = true;
      }

      let pageMaxTime = 0; // newest date seen on this page
      for (const doc of docs) {
        const txn = mapDocument(doc);
        if (!txn) continue;
        const t = new Date(txn.date + 'T00:00:00').getTime();
        if (t > pageMaxTime) pageMaxTime = t;
        if (t < cutoff.getTime()) continue; // backdated line older than the window
        out.push(txn);
      }

      // Short page → last page reached.
      if (docs.length < PAGE_SIZE) break;
      // Newest-first ordering: once even the newest doc on a page predates the
      // cutoff, every deeper (older) page is out of range too — stop paging.
      if (pageMaxTime && pageMaxTime < cutoff.getTime()) break;
    }

    return out;
  },
};
