import { Sparkles } from 'lucide-react';

export function BrandMark() {
  return (
    <div className="flex items-center gap-3" aria-label="Elsewhere">
      <span className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/8 text-amber-200 shadow-[0_0_30px_rgba(249,217,140,.18)]">
        <Sparkles size={16} strokeWidth={1.7} />
      </span>
      <span className="font-serif text-xl tracking-[0.08em] text-stone-100">Elsewhere</span>
    </div>
  );
}
