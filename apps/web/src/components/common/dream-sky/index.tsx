/** The dusk sky behind every page: soft blues above, low orange light near the horizon, a slow drifting haze. */
export function DreamSky({ calm = false }: { calm?: boolean }) {
  return (
    <div className={calm ? 'dream-sky dream-sky-calm' : 'dream-sky'} aria-hidden="true">
      <span className="dream-sun" />
      <span className="dream-haze" />
    </div>
  );
}
