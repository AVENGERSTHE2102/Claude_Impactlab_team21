/**
 * Sarvam AI Speech-to-Text transcription.
 * Endpoint: https://api.sarvam.ai/speech-to-text
 * Model: saarika:v2 (supports Hindi, Marathi, and other Indian languages)
 * Throws on missing key or non-200 so callers can fall back to Whisper.
 */

import type { Transcription } from '../types2';

export async function sarvamTranscribe(audio: Buffer, mimeType: string): Promise<Transcription> {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    throw new Error('SARVAM_API_KEY not configured');
  }

  const form = new FormData();
  // Determine file extension from mime type for the filename
  const ext = mimeTypeToExt(mimeType);
  form.append('file', new Blob([audio as unknown as BlobPart], { type: mimeType }), `audio.${ext}`);
  form.append('model', 'saarika:v2');
  form.append('with_timestamps', 'false');

  const response = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
    },
    body: form,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Sarvam STT failed: HTTP ${response.status} — ${body.slice(0, 200)}`);
  }

  const data = await response.json() as {
    transcript?: string;
    language_code?: string;
    language?: string;
  };

  const transcript = data.transcript?.trim() || '';
  const language = data.language_code || data.language || 'Unknown';

  return { transcript, language, source: 'sarvam' };
}

function mimeTypeToExt(mimeType: string): string {
  const map: Record<string, string> = {
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/webm': 'webm',
    'audio/flac': 'flac',
    'audio/aac': 'aac',
    'application/ogg': 'ogg',
  };
  return map[mimeType] || 'ogg';
}
