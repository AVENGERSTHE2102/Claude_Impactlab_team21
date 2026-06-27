/**
 * WhatsApp provider abstraction layer — adapter pattern.
 * Switch implementations via WA_IMPL env: 'webjs' (default) | 'telegram' | 'sms'
 */

export interface InboundMessage {
  providerId: string;
  from: string;
  /** The chat to reply into. For an incoming message this is `from`; for a
   *  self-/own message (fromMe) it is the recipient chat. Reply here, not `from`. */
  chatId?: string;
  fromMe?: boolean;
  text?: string;
  media?: { mimeType: string; buffer: Buffer; kind: 'audio' | 'image' };
  timestamp: number;
  raw: unknown;
}

/** Zero-width marker the worker prepends to every message IT sends, so that —
 *  when intercepting your own self-chat — the provider can skip the bot's own
 *  replies and never loop. Invisible to the user. */
export const BOT_MARKER = '​';

export interface OutboundMessage {
  to: string;
  text: string;
  media?: { mimeType: string; buffer: Buffer };
}

export interface WhatsAppProvider {
  readonly id: string;
  init(): Promise<void>;
  onMessage(h: (m: InboundMessage) => Promise<void>): void;
  send(msg: OutboundMessage): Promise<{ ok: boolean; id?: string; error?: string }>;
  status(): Promise<{ connected: boolean; qr?: string | null }>;
}

export function getProvider(): WhatsAppProvider {
  const impl = (process.env.WA_IMPL || 'webjs').toLowerCase();

  if (impl === 'telegram') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { TelegramProvider } = require('./telegram') as typeof import('./telegram');
    return new TelegramProvider();
  }

  if (impl === 'sms') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SmsProvider } = require('./sms') as typeof import('./sms');
    return new SmsProvider();
  }

  // default: 'webjs'
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebJsProvider } = require('./webjs') as typeof import('./webjs');
  return new WebJsProvider();
}
