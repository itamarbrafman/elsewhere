/** The album's name at dawn: a low sun peeks up past its end and the light crosses the letters, rose before gold. */
export function SunriseTitle({ text, className }: { text: string; className?: string }) {
  return (
    <h1 className={`sunrise-title ${className ?? ''}`}>
      <span className="sunrise-line">{text}</span>
    </h1>
  );
}
