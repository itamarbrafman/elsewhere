import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type HazeMenuItem = { label: string; onSelect: () => void; current?: boolean };

/** The one header every page shares: the wordmark leads home, and everything else lives in a quiet menu. */
export function HazeHeader({ onHome, items }: { onHome: () => void; items: HazeMenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="relative z-20 flex items-center justify-between px-5 py-5 md:px-8">
      <button className="haze-wordmark" onClick={onHome}>elsewhere</button>
      <button className="haze-icon" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>
      <nav className="haze-menu" data-open={open} inert={!open} aria-label="More">
        {items.map((item) => (
          <button
            key={item.label}
            aria-current={item.current ? 'page' : undefined}
            onClick={() => {
              setOpen(false);
              item.onSelect();
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
