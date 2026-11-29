import { useState } from 'react';

function initials(name: string): string {
  const suffixes = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
  const parts = name
    .split(/\s+/)
    .map((part) => part.replace(/[^A-Za-zÀ-ÿ]/g, ''))
    .filter(Boolean)
    .filter((part) => !suffixes.has(part.toLowerCase()));
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Fallback({ name }: { name: string }) {
  return (
    <div className="initials" aria-hidden="true">
      {initials(name)}
    </div>
  );
}

export function Portraits({ name, images }: { name: string; images: readonly string[] }) {
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const photos = images.slice(0, 3);
  if (photos.length === 0) {
    return (
      <div className="photos count-1">
        <Fallback name={name} />
      </div>
    );
  }
  return (
    <div className={`photos count-${photos.length}`}>
      {photos.map((src, index) =>
        failed[index] ? (
          <Fallback key={src} name={name} />
        ) : (
          <img
            key={src}
            src={src}
            alt={index === 0 ? name : ''}
            decoding="async"
            onError={() => setFailed((current) => ({ ...current, [index]: true }))}
          />
        ),
      )}
    </div>
  );
}
