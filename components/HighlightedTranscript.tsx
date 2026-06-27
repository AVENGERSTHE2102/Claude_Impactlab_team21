interface Highlight {
  label: string;
  value: string;
  importance: 'high' | 'med';
}

interface HighlightedTranscriptProps {
  original?: string | null;
  translated_en?: string | null;
  highlights?: Highlight[];
}

export function HighlightedTranscript({
  original,
  translated_en,
  highlights = [],
}: HighlightedTranscriptProps) {
  return (
    <div className="space-y-3">
      {/* Highlighted chips */}
      {highlights.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {highlights.map((h, i) => (
            <div
              key={i}
              className={`flex flex-col rounded-md px-3 py-1.5 border ${
                h.importance === 'high'
                  ? 'bg-primary/8 border-primary/25 text-primary'
                  : 'bg-surface-soft border-hairline text-body'
              }`}
            >
              <span
                className={`text-[10px] uppercase tracking-wider font-medium ${
                  h.importance === 'high' ? 'text-primary-active' : 'text-muted-soft'
                }`}
              >
                {h.label}
              </span>
              <span className="text-sm font-medium leading-snug">{h.value}</span>
            </div>
          ))}
        </div>
      )}

      {/* Translated text */}
      {translated_en && (
        <div className="bg-surface-card border border-hairline rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-muted-soft mb-1">
            Translated (English)
          </p>
          <p className="text-sm text-body leading-relaxed">{translated_en}</p>
        </div>
      )}

      {/* Original text */}
      {original && original !== translated_en && (
        <div className="bg-canvas border border-hairline rounded-lg p-3">
          <p className="text-[10px] uppercase tracking-wider text-muted-soft mb-1">
            Original transcript
          </p>
          <p className="text-sm text-muted leading-relaxed font-mono">{original}</p>
        </div>
      )}

      {!highlights.length && !translated_en && !original && (
        <p className="text-sm text-muted-soft italic">No transcript available.</p>
      )}
    </div>
  );
}
