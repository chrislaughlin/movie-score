import { useState } from 'react';

export function EndControl({ detail, onEnd }: { detail: string; onEnd: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="text-btn" onClick={() => setOpen(true)}>
        End game
      </button>
    );
  }
  return (
    <div className="end-confirm" role="group" aria-label="End the game">
      <p>{detail}</p>
      <button type="button" className="danger" onClick={onEnd}>
        End now
      </button>
      <button type="button" className="text-btn" onClick={() => setOpen(false)}>
        Keep playing
      </button>
    </div>
  );
}
