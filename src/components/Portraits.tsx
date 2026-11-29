import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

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

const staggerMs = [0, 50, 90] as const;

export function Portraits({
  name,
  images,
  animateIn = false,
  onReady,
}: {
  name: string;
  images: readonly string[];
  animateIn?: boolean;
  onReady?: () => void;
}) {
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [entrance] = useState(animateIn);
  const reduce = useReducedMotion();
  const onReadyRef = useRef(onReady);
  const photos = images.slice(0, 3);
  const count = Math.max(1, photos.length);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (!entrance || !onReadyRef.current) return;
    const lastDelay = reduce ? 0 : staggerMs[Math.min(count - 1, staggerMs.length - 1)];
    const duration = reduce ? 180 : 320;
    const id = window.setTimeout(() => onReadyRef.current?.(), lastDelay + duration + 40);
    return () => window.clearTimeout(id);
  }, [entrance, count, reduce]);

  const renderPhoto = (src: string | null, index: number) => {
    const body =
      src == null || failed[index] ? (
        <Fallback name={name} />
      ) : (
        <img
          src={src}
          alt={index === 0 ? name : ''}
          decoding="async"
          onError={() => setFailed((current) => ({ ...current, [index]: true }))}
        />
      );

    if (!entrance) return body;

    return (
      <motion.div
        key={src ?? `fallback-${index}`}
        className="photo-frame"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: reduce ? 0.18 : 0.32,
          delay: reduce ? 0 : staggerMs[Math.min(index, staggerMs.length - 1)] / 1000,
          ease: [0.23, 1, 0.32, 1],
        }}
      >
        {body}
      </motion.div>
    );
  };

  if (photos.length === 0) {
    return (
      <div className={`photos count-1${entrance ? ' is-entering' : ''}`}>{renderPhoto(null, 0)}</div>
    );
  }

  return (
    <div className={`photos count-${photos.length}${entrance ? ' is-entering' : ''}`}>
      {photos.map((src, index) => renderPhoto(src, index))}
    </div>
  );
}
