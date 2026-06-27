'use client';

import { useState, useRef } from 'react';
import { ImagePlus, Mic, MicOff, Upload, Send } from 'lucide-react';
import { createReport } from '@/lib/v2/api';
import type { CreateReportResponse } from '@/lib/v2/api';

interface OperatorIntakeProps {
  onResult: (data: CreateReportResponse) => void;
}

export function OperatorIntake({ onResult }: OperatorIntakeProps) {
  const [text, setText] = useState('');
  const [intent, setIntent] = useState<'LOST' | 'FOUND'>('LOST');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);

  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  async function blobToBase64(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  // --- Audio recording ---
  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioName('recording.webm');
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRef.current = mr;
      setRecording(true);
    } catch {
      setError('Microphone access denied.');
    }
  }

  function stopRecording() {
    mediaRef.current?.stop();
    mediaRef.current = null;
    setRecording(false);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioBlob(file);
    setAudioName(file.name);
  }

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageBlob(file);
    setImageName(file.name);
  }

  function clearAudio() {
    setAudioBlob(null);
    setAudioName(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function clearImage() {
    setImageBlob(null);
    setImageName(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  }

  // --- Submit ---
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() && !audioBlob && !imageBlob) {
      setError('Please enter a description or attach audio/image.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let audioBase64: string | undefined;
      let mimeType: string | undefined;
      if (audioBlob) {
        audioBase64 = await blobToBase64(audioBlob);
        mimeType = audioBlob.type || 'audio/webm';
      }
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      if (imageBlob) {
        imageBase64 = await blobToBase64(imageBlob);
        imageMimeType = imageBlob.type || 'image/jpeg';
      }
      const data = await createReport({
        text: text.trim() || undefined,
        audioBase64,
        mimeType,
        imageBase64,
        imageMimeType,
        intent,
        channel: 'operator',
        consent: true,
      });
      onResult(data);
      // Reset form
      setText('');
      clearAudio();
      clearImage();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Intent toggle */}
      <div className="flex items-center gap-1 bg-surface-soft border border-hairline rounded-lg p-1 w-fit">
        {(['LOST', 'FOUND'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setIntent(v)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              intent === v
                ? v === 'LOST'
                  ? 'bg-error text-on-dark'
                  : 'bg-success text-on-dark'
                : 'text-muted hover:text-body'
            }`}
          >
            {v === 'LOST' ? 'Looking for someone' : 'Found someone'}
          </button>
        ))}
      </div>

      {/* Image section */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-body-strong">Image (optional)</span>
        <label className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border border-hairline bg-canvas hover:bg-surface-soft cursor-pointer transition-colors min-h-[40px]">
          <ImagePlus size={15} />
          Upload image
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleImageChange}
          />
        </label>

        {imageName && (
          <div className="flex items-center gap-2 text-xs bg-primary/8 border border-primary/25 text-primary px-3 py-1.5 rounded-md">
            <span className="font-mono truncate max-w-[160px]">{imageName}</span>
            <button
              type="button"
              onClick={clearImage}
              className="text-primary hover:text-body transition-colors font-bold"
            >
              x
            </button>
          </div>
        )}
      </div>

      {/* Text description */}
      <div>
        <label className="block text-sm font-medium text-body-strong mb-1.5">
          Describe the person
          <span className="ml-1 text-xs text-muted-soft font-normal">
            — any language, or relay exactly what the pilgrim is saying
          </span>
        </label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder="E.g. — 'Elderly woman, white saree, last seen near Ramkund ghat, Hindi speaker, visually impaired…'"
          className="w-full bg-canvas border border-hairline rounded-lg px-4 py-3 text-sm text-body-strong placeholder:text-muted-soft focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-none transition"
        />
      </div>

      {/* Audio section */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-body-strong">Audio (optional)</span>

        {/* Hold-to-record */}
        <button
          type="button"
          onPointerDown={startRecording}
          onPointerUp={stopRecording}
          onPointerLeave={stopRecording}
          disabled={loading}
          className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border transition-colors select-none min-h-[40px] ${
            recording
              ? 'bg-error border-error text-on-dark'
              : 'bg-canvas border-hairline text-body hover:bg-surface-soft'
          }`}
        >
          {recording ? <MicOff size={15} /> : <Mic size={15} />}
          {recording ? 'Recording… (release to stop)' : 'Hold to record'}
        </button>

        {/* File upload */}
        <label className="flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border border-hairline bg-canvas hover:bg-surface-soft cursor-pointer transition-colors min-h-[40px]">
          <Upload size={15} />
          Upload audio
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={handleFileChange}
          />
        </label>

        {/* Audio attached indicator */}
        {audioName && (
          <div className="flex items-center gap-2 text-xs bg-accent-teal/10 border border-accent-teal/30 text-accent-teal px-3 py-1.5 rounded-md">
            <span className="font-mono truncate max-w-[160px]">{audioName}</span>
            <button
              type="button"
              onClick={clearAudio}
              className="text-accent-teal hover:text-body transition-colors font-bold"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <p className="text-sm text-error bg-error/8 border border-error/25 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={loading || recording}
        className="flex items-center gap-2 bg-primary hover:bg-primary-active text-on-dark text-sm font-medium px-6 py-2.5 rounded-md transition-colors disabled:opacity-50 min-h-[44px]"
      >
        {loading ? (
          <>
            <span className="animate-spin inline-block h-4 w-4 border-2 border-on-dark border-t-transparent rounded-full" />
            Claude is parsing…
          </>
        ) : (
          <>
            <Send size={15} />
            Submit report
          </>
        )}
      </button>
    </form>
  );
}
