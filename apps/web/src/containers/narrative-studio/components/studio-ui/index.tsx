import { type ReactNode } from 'react';
import { Image as ImageIcon } from 'lucide-react';

export function StudioModal({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#07090e]/86 p-4 backdrop-blur-xl"><section className="relative mx-auto my-8 w-full max-w-3xl rounded-[2rem] border border-white/12 bg-[#151a24] p-6 shadow-2xl md:p-9"><p className="eyebrow">{eyebrow}</p><h2 className="mb-7 mt-3 font-serif text-3xl">{title}</h2>{children}</section></div>;
}

export function Field({ label, number, children }: { label: string; number?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-white/38">{number ? <span className="grid size-5 place-items-center rounded-full border border-white/10 text-[0.6rem] text-amber-100/55">{number}</span> : null}{label}</span>{children}</label>;
}

export function ModeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button role="tab" aria-selected={active} onClick={onClick} className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs transition sm:px-4 ${active ? 'bg-white/10 text-white' : 'text-white/38 hover:text-white/70'}`}>{icon}<span className="hidden sm:inline">{label}</span></button>;
}

export function PhotoReference({ value }: { value: string }) {
  const isUrl = /^https?:\/\//i.test(value);
  return isUrl ? <a href={value} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-white/38 underline decoration-white/20 underline-offset-4 hover:text-white"><ImageIcon size={13} />Photo</a> : <span className="flex items-center gap-2"><ImageIcon size={13} />{value}</span>;
}
