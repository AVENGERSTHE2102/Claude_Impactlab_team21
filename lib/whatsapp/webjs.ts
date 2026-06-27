/**
 * WhatsApp Web.js provider — uses whatsapp-web.js with LocalAuth (persists session).
 * QR code is printed to terminal and also stored for status() polling.
 *
 * NOTE: whatsapp-web.js types are incomplete; narrow @ts-expect-error usage is applied
 * only where the library's own typings are missing/wrong.
 */

import { BOT_MARKER } from './provider';
import type { InboundMessage, OutboundMessage, WhatsAppProvider } from './provider';

/** Reduce a WhatsApp JID / phone to its last 10 digits for comparison
 *  (handles country-code prefixes and the @c.us suffix). */
function numKey(jid: string | undefined): string {
  return (jid || '').replace(/\D/g, '').slice(-10);
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const qrcode = require('qrcode-terminal');

export class WebJsProvider implements WhatsAppProvider {
  readonly id = 'webjs';

  private client: unknown;
  private _connected = false;
  private _qr: string | null = null;
  private _handler: ((m: InboundMessage) => Promise<void>) | null = null;

  // Interception scope. WA_INTERCEPT = comma-separated numbers, or 'all'.
  // Default: all chats, because this worker is explicitly opt-in when running.
  private _allow: Set<string>;
  private _interceptAll: boolean;

  constructor() {
    const raw = (process.env.WA_INTERCEPT || 'all').trim();
    this._interceptAll = raw.toLowerCase() === 'all';
    this._allow = new Set(
      raw.split(',').map((s) => numKey(s)).filter(Boolean),
    );

    this.client = new Client({
      authStrategy: new LocalAuth({ clientId: 'jeevsamveda-setu' }),
      puppeteer: {
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
        headless: true,
      },
    });
  }

  async init(): Promise<void> {
    const c = this.client as {
      on(event: string, cb: (...args: unknown[]) => void): void;
      initialize(): Promise<void>;
    };

    // @ts-expect-error whatsapp-web.js event typings are incomplete
    c.on('qr', (qr: string) => {
      this._qr = qr;
      this._connected = false;
      console.log('[WebJsProvider] QR code received — scan with WhatsApp:');
      qrcode.generate(qr, { small: true });
    });

    c.on('ready', () => {
      this._connected = true;
      this._qr = null;
      console.log('[WebJsProvider] Client is ready and connected.');
    });

    // @ts-expect-error whatsapp-web.js event typings are incomplete
    c.on('disconnected', (reason: string) => {
      this._connected = false;
      console.warn(`[WebJsProvider] Disconnected: ${reason}`);
    });

    // @ts-expect-error whatsapp-web.js event typings are incomplete
    c.on('auth_failure', (msg: string) => {
      this._connected = false;
      console.error(`[WebJsProvider] Auth failure: ${msg}`);
    });

    // We listen to 'message_create' (NOT 'message') because the normal 'message'
    // event only fires for messages from OTHER people — it excludes the
    // "message yourself" chat and anything you send. message_create covers both
    // (fromMe true/false), letting you test by texting your own number.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    c.on('message_create', async (msg: any) => {
      if (!this._handler) return;
      const skipReason = this._skipReason(msg);
      if (skipReason) {
        console.log(
          `[WebJsProvider] Skipped message_create (${skipReason}) from=${msg.from} to=${msg.to} fromMe=${!!msg.fromMe} hasMedia=${!!msg.hasMedia} body="${String(msg.body || '').slice(0, 80)}"`,
        );
        return;
      }
      try {
        const inbound = await this._normalizeMessage(msg);
        console.log(
          `[WebJsProvider] Intercepted message from=${inbound.from} chat=${inbound.chatId ?? inbound.from} fromMe=${!!inbound.fromMe} media=${inbound.media?.kind ?? 'none'} text="${inbound.text?.slice(0, 80) ?? ''}"`,
        );
        await this._handler(inbound);
      } catch (err) {
        console.error('[WebJsProvider] Error handling inbound message:', err);
      }
    });

    console.log(
      `[WebJsProvider] Intercepting: ${this._interceptAll ? 'ALL chats' : [...this._allow].join(', ') + ' + self-chat'}`,
    );
    await c.initialize();
  }

  onMessage(h: (m: InboundMessage) => Promise<void>): void {
    this._handler = h;
  }

  async send(msg: OutboundMessage): Promise<{ ok: boolean; id?: string; error?: string }> {
    try {
      const c = this.client as {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        sendMessage(to: string, content: any): Promise<{ id: { _serialized: string } }>;
      };

      const content: unknown = msg.text;
      if (msg.media) {
        const media = new MessageMedia(
          msg.media.mimeType,
          msg.media.buffer.toString('base64'),
        );
        const result = await c.sendMessage(msg.to, media);
        // Also send text as caption via a second message if provided
        if (msg.text) await c.sendMessage(msg.to, msg.text);
        return { ok: true, id: result.id._serialized };
      }

      const result = await c.sendMessage(msg.to, content as string);
      return { ok: true, id: result.id._serialized };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[WebJsProvider] send() failed:`, error);
      return { ok: false, error };
    }
  }

  async status(): Promise<{ connected: boolean; qr?: string | null }> {
    return { connected: this._connected, qr: this._qr };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /** Return null when an incoming/self message should be ingested; otherwise explain why it was skipped. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _skipReason(msg: any): string | null {
    // ignore status/broadcast and non-content events
    if (msg.from === 'status@broadcast' || msg.isStatus) return 'status/broadcast';
    const body: string = msg.body || '';
    // never re-process the bot's own replies (loop guard for the self-chat)
    if (body.startsWith(BOT_MARKER)) return 'bot marker';
    if (!body && !msg.hasMedia) return 'empty';

    if (this._interceptAll) return null;
    // self-chat ("message yourself"): from === to
    if (msg.from && msg.to && msg.from === msg.to) return null;
    // otherwise the other party's number must be on the allowlist
    const other = msg.fromMe ? msg.to : msg.from;
    return this._allow.has(numKey(other)) ? null : `not allowlisted (${numKey(other) || other || 'unknown'})`;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async _normalizeMessage(msg: any): Promise<InboundMessage> {
    let media: InboundMessage['media'] | undefined;

    if (msg.hasMedia) {
      try {
        const downloaded: { mimetype: string; data: string } = await msg.downloadMedia();
        if (downloaded && downloaded.data) {
          const mimeType: string = downloaded.mimetype || 'application/octet-stream';
          const buffer = Buffer.from(downloaded.data, 'base64');
          const kind: 'audio' | 'image' =
            mimeType.startsWith('audio/') || mimeType === 'application/ogg'
              ? 'audio'
              : 'image';
          media = { mimeType, buffer, kind };
        }
      } catch (err) {
        console.warn('[WebJsProvider] Failed to download media:', err);
      }
    }

    const fromMe = !!msg.fromMe;
    return {
      providerId: this.id,
      from: msg.from as string,
      // reply into the right chat: for your own/self messages that's msg.to
      chatId: (fromMe ? msg.to : msg.from) as string,
      fromMe,
      text: msg.body as string | undefined,
      media,
      timestamp: (msg.timestamp as number) * 1000,
      raw: msg,
    };
  }
}
