/**
 * Telegram long-poll provider — reliable backup channel (no QR code needed).
 * Uses raw fetch against the Bot API: getUpdates (long-poll) + sendMessage.
 * Token from TELEGRAM_BOT_TOKEN env var.
 */

import type { InboundMessage, OutboundMessage, WhatsAppProvider } from './provider';

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number; first_name?: string; username?: string };
    chat: { id: number };
    date: number;
    text?: string;
    voice?: { file_id: string; mime_type?: string; duration?: number };
    audio?: { file_id: string; mime_type?: string };
  };
}

interface TelegramResponse<T> {
  ok: boolean;
  result: T;
  description?: string;
}

export class TelegramProvider implements WhatsAppProvider {
  readonly id = 'telegram';

  private token: string;
  private baseUrl: string;
  private _connected = false;
  private _offset = 0;
  private _handler: ((m: InboundMessage) => Promise<void>) | null = null;
  private _pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.token = process.env.TELEGRAM_BOT_TOKEN || '';
    this.baseUrl = `https://api.telegram.org/bot${this.token}`;
  }

  async init(): Promise<void> {
    if (!this.token) {
      console.warn('[TelegramProvider] TELEGRAM_BOT_TOKEN not set — provider will be a no-op.');
      return;
    }

    // Verify bot token by calling getMe
    try {
      const res = await fetch(`${this.baseUrl}/getMe`);
      const data = await res.json() as TelegramResponse<{ username: string }>;
      if (data.ok) {
        this._connected = true;
        console.log(`[TelegramProvider] Connected as @${data.result.username}`);
      } else {
        console.error(`[TelegramProvider] getMe failed: ${data.description}`);
      }
    } catch (err) {
      console.error('[TelegramProvider] init() failed:', err);
    }

    this._startPolling();
  }

  onMessage(h: (m: InboundMessage) => Promise<void>): void {
    this._handler = h;
  }

  async send(msg: OutboundMessage): Promise<{ ok: boolean; id?: string; error?: string }> {
    if (!this.token) {
      return { ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' };
    }

    try {
      const chatId = msg.to.replace(/^telegram:/, '');
      const body: Record<string, unknown> = {
        chat_id: chatId,
        text: msg.text,
        parse_mode: 'Markdown',
      };

      const res = await fetch(`${this.baseUrl}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json() as TelegramResponse<{ message_id: number }>;
      if (data.ok) {
        return { ok: true, id: `tg-${data.result.message_id}` };
      }
      return { ok: false, error: data.description };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error('[TelegramProvider] send() failed:', error);
      return { ok: false, error };
    }
  }

  async status(): Promise<{ connected: boolean; qr?: string | null }> {
    return { connected: this._connected, qr: null };
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private _startPolling(): void {
    const poll = async () => {
      if (!this._handler || !this.token) {
        this._pollTimer = setTimeout(poll, 2000);
        return;
      }

      try {
        const url = `${this.baseUrl}/getUpdates?offset=${this._offset}&timeout=20&allowed_updates=["message"]`;
        const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
        const data = await res.json() as TelegramResponse<TelegramUpdate[]>;

        if (data.ok && data.result.length > 0) {
          for (const update of data.result) {
            this._offset = update.update_id + 1;
            if (update.message) {
              const inbound = await this._normalizeUpdate(update);
              if (inbound && this._handler) {
                await this._handler(inbound).catch((err) =>
                  console.error('[TelegramProvider] handler error:', err)
                );
              }
            }
          }
        }
      } catch (err) {
        // Network blip — log and retry
        console.warn('[TelegramProvider] Poll error:', err instanceof Error ? err.message : err);
      }

      this._pollTimer = setTimeout(poll, 500);
    };

    poll().catch(() => {});
  }

  private async _normalizeUpdate(update: TelegramUpdate): Promise<InboundMessage | null> {
    const msg = update.message;
    if (!msg) return null;

    const from = `telegram:${msg.chat.id}`;
    let media: InboundMessage['media'] | undefined;

    const voiceFileId = msg.voice?.file_id || msg.audio?.file_id;
    if (voiceFileId) {
      try {
        const buffer = await this._downloadFile(voiceFileId);
        const mimeType = msg.voice?.mime_type || msg.audio?.mime_type || 'audio/ogg';
        media = { mimeType, buffer, kind: 'audio' };
      } catch (err) {
        console.warn('[TelegramProvider] Failed to download voice:', err);
      }
    }

    return {
      providerId: this.id,
      from,
      text: msg.text,
      media,
      timestamp: msg.date * 1000,
      raw: update,
    };
  }

  private async _downloadFile(fileId: string): Promise<Buffer> {
    const pathRes = await fetch(`${this.baseUrl}/getFile?file_id=${fileId}`);
    const pathData = await pathRes.json() as TelegramResponse<{ file_path: string }>;
    if (!pathData.ok) throw new Error(`getFile failed: ${pathData.description}`);

    const fileUrl = `https://api.telegram.org/file/bot${this.token}/${pathData.result.file_path}`;
    const fileRes = await fetch(fileUrl);
    if (!fileRes.ok) throw new Error(`File download failed: ${fileRes.status}`);

    const arrayBuffer = await fileRes.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }
}
