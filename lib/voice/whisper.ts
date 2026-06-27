/**
 * Groq Whisper transcription — fallback STT.
 * Endpoint: https://api.groq.com/openai/v1/audio/transcriptions
 * Model: whisper-large-v3
 * Throws on missing key or non-200 so callers know to use the stub.
 */

import type { Transcription } from '../types2';

export async function whisperTranscribe(audio: Buffer, mimeType: string): Promise<Transcription> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error('GROQ_API_KEY not configured');
  }

  const ext = mimeTypeToExt(mimeType);
  const form = new FormData();
  form.append('file', new Blob([audio as unknown as BlobPart], { type: mimeType }), `audio.${ext}`);
  form.append('model', 'whisper-large-v3');
  form.append('response_format', 'verbose_json');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Groq Whisper failed: HTTP ${response.status} — ${body.slice(0, 200)}`);
  }

  const data = await response.json() as {
    text?: string;
    language?: string;
  };

  const transcript = data.text?.trim() || '';
  const language = data.language || 'Unknown';

  return { transcript, language, source: 'whisper' };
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
