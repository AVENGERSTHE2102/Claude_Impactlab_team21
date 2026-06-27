/**
 * JeevSamveda Setu — WhatsApp Worker
 *
 * Standalone long-lived process. Run with:
 *   npx tsx scripts/wa-worker.ts
 *
 * Responsibilities:
 *   1. Inits the WhatsApp provider (controlled by WA_IMPL env)
 *   2. Forwards inbound messages (text/audio) to /api/wa/webhook
 *   3. Polls /api/outbox/drain and sends pending outbound messages
 *   4. Posts periodic status to /api/wa/status
 */

import { getProvider, BOT_MARKER } from '@/lib/whatsapp/provider';

// Next loads .env.local automatically, but this standalone tsx worker does not.
// Load it here so APP_URL, WA_INTERCEPT, WA_REQUIRE_INTAKE_SIGNAL, and provider
// keys behave the same whether launched by npm or directly with tsx.
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { config } = require('dotenv') as typeof import('dotenv');
  config({ path: '.env.local' });
} catch {
  // dotenv is a dev dependency in this project; if unavailable, fall back to shell env.
}

const BASE_URL = process.env.APP_URL || 'http://localhost:3000';
const POLL_INTERVAL_MS = 5_000;
const REQUIRE_INTAKE_SIGNAL = (process.env.WA_REQUIRE_INTAKE_SIGNAL ?? 'false').toLowerCase() !== 'false';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function safeFetch(
  url: string,
  body: unknown,
  label: string,
  timeoutMs = 10_000,
): Promise<{ ok: boolean; data: unknown }> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      console.warn(`[wa-worker] ${label} returned ${res.status} for ${url}:`, data);
    }
    return { ok: res.ok, data };
  } catch (err) {
    console.warn(`[wa-worker] ${label} fetch failed for ${url}:`, err instanceof Error ? err.message : err);
    return { ok: false, data: null };
  }
}

function inferIntent(text: string | undefined): 'LOST' | 'FOUND' | undefined {
  const t = (text ?? '').toLowerCase();
  if (/\b(found|found person|mila|mili|mil gaya|mil gayi|sapadla|sapadli)\b/.test(t)) return 'FOUND';
  if (/\b(lost|missing|lost person|kho gaya|kho gayi|lapata|haravla|haravli)\b/.test(t)) return 'LOST';
  const caseHeader = t.match(/\b(case|intent|type|status)\s*:\s*(lost|found|missing)\b/);
  if (caseHeader?.[2] === 'found') return 'FOUND';
  if (caseHeader?.[2] === 'lost' || caseHeader?.[2] === 'missing') return 'LOST';
  return undefined;
}

function looksLikeIntake(text: string | undefined, hasMedia: boolean): boolean {
  if (hasMedia) return true;
  const t = (text ?? '').toLowerCase();
  if (!t.trim()) return false;
  return /\b(lost|found|missing|name|naam|description|desc|age|umar|gender|last seen|wearing|pehna|phone|mobile|case|person|pilgrim|kho gaya|kho gayi|lapata)\b/.test(t);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log(`[wa-worker] Starting — provider: ${process.env.WA_IMPL || 'webjs'}, app: ${BASE_URL}`);

  const provider = getProvider();

  // Register inbound message handler BEFORE init so we don't miss early messages
  provider.onMessage(async (msg) => {
    try {
      console.log(`[wa-worker] Inbound${msg.fromMe ? ' (self)' : ''} from ${msg.from}: ${msg.text?.slice(0, 80) ?? '(media)'}${msg.media ? ` [${msg.media.kind}/${msg.media.mimeType}]` : ''}`);

      if (REQUIRE_INTAKE_SIGNAL && !looksLikeIntake(msg.text, Boolean(msg.media))) {
        console.log(`[wa-worker] Ignored non-intake message from ${msg.from}`);
        return;
      }

      const payload: Record<string, unknown> = {
        from: msg.from,
        text: msg.text,
        mimeType: msg.media?.mimeType,
      };

      const inferredIntent = inferIntent(msg.text);
      if (inferredIntent) payload.intent = inferredIntent;

      if (msg.media?.kind === 'audio') {
        payload.audioBase64 = msg.media.buffer.toString('base64');
      } else if (msg.media?.kind === 'image') {
        payload.imageBase64 = msg.media.buffer.toString('base64');
        payload.imageMimeType = msg.media.mimeType;
      }

      const { ok, data } = await safeFetch(
        `${BASE_URL}/api/wa/webhook`,
        payload,
        'webhook',
        120_000,
      );

      if (ok && data && typeof data === 'object' && 'reply' in data) {
        const reply = (data as { reply: string }).reply;
        if (reply) {
          const to = msg.chatId || msg.from;
          // BOT_MARKER lets the provider skip this reply when intercepting the self-chat (no loop)
          const sent = await provider.send({ to, text: BOT_MARKER + reply });
          if (!sent.ok) {
            console.warn(`[wa-worker] Failed to send reply to ${to}:`, sent.error);
          } else {
            console.log(`[wa-worker] Replied to ${to}: ${reply.slice(0, 80)}`);
          }
        }
      } else if (!ok) {
        console.warn(`[wa-worker] Webhook returned non-OK for message from ${msg.from}`);
      }
    } catch (err) {
      // Never crash the worker on a single bad message
      console.error(`[wa-worker] Unhandled error in message handler:`, err);
    }
  });

  // Initialize provider (blocks until QR scanned for webjs, fast for telegram/sms)
  try {
    await provider.init();
    console.log(`[wa-worker] Provider '${provider.id}' initialized.`);
  } catch (err) {
    console.error('[wa-worker] Provider init failed:', err);
    process.exit(1);
  }

  // ---------------------------------------------------------------------------
  // Polling loop: status + outbox drain
  // ---------------------------------------------------------------------------

  const pollLoop = async () => {
    // 1. Report provider status to app
    try {
      const st = await provider.status();
      await safeFetch(`${BASE_URL}/api/wa/status`, st, 'status');
    } catch (err) {
      console.warn('[wa-worker] Status post error:', err);
    }

    // 2. Drain outbox — pick up messages queued by the app
    try {
      const { ok, data } = await safeFetch(
        `${BASE_URL}/api/outbox/drain`,
        { markSent: true },
        'outbox/drain',
      );

      if (ok && data && typeof data === 'object' && 'pending' in data) {
        const items = (data as { pending: Array<{ to_handle?: string; to?: string; body: { text: string } }> }).pending;
        if (Array.isArray(items) && items.length > 0) {
          console.log(`[wa-worker] Draining ${items.length} outbox item(s)…`);
          for (const item of items) {
            const to = item.to_handle || item.to;
            if (!to) {
              console.warn('[wa-worker] Outbox item missing recipient, skipping.');
              continue;
            }
            const text = item.body?.text;
            if (!text) {
              console.warn(`[wa-worker] Outbox item for ${to} has no text, skipping.`);
              continue;
            }
            const result = await provider.send({ to, text: BOT_MARKER + text });
            if (result.ok) {
              console.log(`[wa-worker] Outbox sent → ${to}: ${text.slice(0, 60)}`);
            } else {
              console.warn(`[wa-worker] Outbox send failed → ${to}:`, result.error);
            }
          }
        }
      }
    } catch (err) {
      console.warn('[wa-worker] Outbox drain error:', err);
    }

    setTimeout(pollLoop, POLL_INTERVAL_MS);
  };

  // Delay first poll slightly to let provider finish init
  setTimeout(pollLoop, 2_000);

  console.log('[wa-worker] Running. Ctrl+C to stop.');
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n[wa-worker] Shutting down…');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n[wa-worker] SIGTERM — shutting down…');
  process.exit(0);
});

main().catch((err) => {
  console.error('[wa-worker] Fatal error:', err);
  process.exit(1);
});
