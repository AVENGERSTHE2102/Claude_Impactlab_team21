/**
 * Voice pipeline — primary export for the API/ingest layer.
 *
 * transcribe()          → try Sarvam → fallback Whisper → stub (never throws)
 * transcribeAndClean()  → transcribe() + cleanAndExtract() — the main entry point
 */

import type { Transcription, CleanedVoice } from '../types2';
import { sarvamTranscribe } from './sarvam';
import { whisperTranscribe } from './whisper';
import { cleanAndExtract } from './clean';

const STUB_TRANSCRIPTION: Transcription = {
  transcript: '[voice transcription unavailable — no STT key configured]',
  language: 'Unknown',
  source: 'stub',
};

/**
 * Transcribe audio using available STT providers.
 * Tries Sarvam first (good for Indian languages), then Groq Whisper.
 * If neither key is configured, returns a safe stub — never throws.
 */
export async function transcribe(audio: Buffer, mimeType: string): Promise<Transcription> {
  // Try Sarvam (primary — best for Indian languages at Kumbh Mela)
  if (process.env.SARVAM_API_KEY) {
    try {
      return await sarvamTranscribe(audio, mimeType);
    } catch (err) {
      console.warn('[voice/transcribe] Sarvam failed, falling back to Whisper:', err instanceof Error ? err.message : err);
    }
  }

  // Try Groq Whisper (fallback)
  if (process.env.GROQ_API_KEY) {
    try {
      return await whisperTranscribe(audio, mimeType);
    } catch (err) {
      console.warn('[voice/transcribe] Whisper failed:', err instanceof Error ? err.message : err);
    }
  }

  // No STT configured — return safe stub
  console.warn('[voice/transcribe] No STT API key configured. Returning stub transcription.');
  return { ...STUB_TRANSCRIPTION };
}

/**
 * Full voice pipeline: transcribe audio then clean/extract structured fields.
 * This is the function the API/ingest layer imports.
 * Never throws — errors surface as graceful stubs in the returned CleanedVoice.
 */
export async function transcribeAndClean(audio: Buffer, mimeType: string): Promise<CleanedVoice> {
  const t = await transcribe(audio, mimeType);
  return cleanAndExtract(t);
}
