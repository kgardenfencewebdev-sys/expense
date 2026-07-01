import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { runSync } from '@/lib/sync';
import { getAdapter } from '@/lib/sources';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Which upstream adapter to run. Default 'sample' keeps existing behaviour; set
// SYNC_SOURCE=flowaccount in .env to switch the whole panel to FlowAccount.
const SOURCE = process.env.SYNC_SOURCE || 'sample';

function nextRunAt(lastRunAt: Date | null | undefined, intervalDays: number): string | null {
  if (!intervalDays) return null;
  const base = lastRunAt ? lastRunAt.getTime() : Date.now();
  return new Date(base + intervalDays * 24 * 60 * 60 * 1000).toISOString();
}

/** GET — status panel: when did we last pull, how much, and when is the next auto-run. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const state = await prisma.syncState.findUnique({
    where: { userId_source: { userId: user.id, source: SOURCE } },
  });
  const interval = state?.autoIntervalDays ?? 0;
  return NextResponse.json({
    ok: true,
    source: SOURCE,
    sourceLabel: getAdapter(SOURCE).label,
    aiEnabled: !!process.env.ANTHROPIC_API_KEY,
    lastSyncedAt: state?.lastSyncedAt ?? null,
    lastRunAt: state?.lastRunAt ?? null,
    lastCount: state?.lastCount ?? 0,
    autoIntervalDays: interval,
    nextRunAt: nextRunAt(state?.lastRunAt ?? null, interval),
  });
}

/** PUT — set the auto-collect cadence (0 = off, or 7 | 15 | 30 days). */
export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const allowed = [0, 7, 15, 30];
  const days = allowed.includes(Number(body.autoIntervalDays)) ? Number(body.autoIntervalDays) : 0;

  const state = await prisma.syncState.upsert({
    where: { userId_source: { userId: user.id, source: SOURCE } },
    create: { userId: user.id, source: SOURCE, autoIntervalDays: days },
    update: { autoIntervalDays: days },
  });
  return NextResponse.json({
    ok: true,
    autoIntervalDays: state.autoIntervalDays,
    nextRunAt: nextRunAt(state.lastRunAt, state.autoIntervalDays),
  });
}

/**
 * POST — run the pipeline.
 *  - Browser: uses the logged-in session.
 *  - Bot/cron: send header `x-sync-token: <SYNC_TOKEN>` and `?email=<user>` so it
 *    can run headless with no browser session.
 */
export async function POST(req: NextRequest) {
  const token = req.headers.get('x-sync-token');
  const envToken = process.env.SYNC_TOKEN;

  let userId: string | null = null;

  if (token && envToken && token === envToken) {
    const email = new URL(req.url).searchParams.get('email');
    if (!email) return NextResponse.json({ ok: false, error: 'email query param required for token auth' }, { status: 400 });
    const u = await prisma.user.findUnique({ where: { email } });
    if (!u) return NextResponse.json({ ok: false, error: 'user not found' }, { status: 404 });
    userId = u.id;
  } else {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    userId = user.id;
  }

  try {
    const result = await runSync(userId, SOURCE);
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'sync failed';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
