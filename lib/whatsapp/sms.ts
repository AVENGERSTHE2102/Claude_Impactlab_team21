/**
 * SMS stub provider — logs outbound messages to console.
 * Used for network-collapse demo scenarios where real messaging is unavailable.
 * No inbound messages (no-op handler). Always reports connected.
 */

import type { InboundMessage, OutboundMessage, WhatsAppProvider } from './provider';

export class SmsProvider implements WhatsAppProvider {
  readonly id = 'sms';

  async init(): Promise<void> {
    console.log('[SmsProvider] Stub SMS provider initialized — outbound messages will be logged only.');
  }

  onMessage(_h: (m: InboundMessage) => Promise<void>): void {
    // Stub: no inbound SMS handling in this implementation
    console.log('[SmsProvider] onMessage registered (no-op — SMS inbound not implemented in stub).');
  }

  async send(msg: OutboundMessage): Promise<{ ok: boolean; id?: string; error?: string }> {
    const id = `sms-stub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    console.log(`[SmsProvider] OUTBOUND SMS → ${msg.to}: ${msg.text.slice(0, 160)}`);
    if (msg.media) {
      console.log(`[SmsProvider]   + media attachment: ${msg.media.mimeType} (${msg.media.buffer.length} bytes, dropped in SMS stub)`);
    }
    return { ok: true, id };
  }

  async status(): Promise<{ connected: boolean; qr?: string | null }> {
    return { connected: true, qr: null };
  }
}
