// Small area chart for the side cards: a scale on the left, a dot on the newest value

const W = 200
const H = 84

/**
 * @param {{
 *   values: number[],
 *   max: number,
 *   ticks: number[],
 *   label: string,
 *   tone?: 'accent' | 'warn' | 'bad',
 * }} props  values: oldest first, at least two; ticks: top to bottom
 */
export default function AreaSpark({ values, max, ticks, label, tone = 'accent' }) {
  const last = values.length - 1
  const points = values.map((y, i) => [(i / last) * W, H - 6 - (y / max) * (H - 16)])
  let line = `M${points[0].join(' ')}`
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const mid = (x0 + x1) / 2
    line += `C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`
  }
  return (
    <div className={`hub-area hub-area-${tone}`} role="img" aria-label={label}>
      <div className="hub-area-ticks">
        {ticks.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <path className="hub-area-fill" d={`${line}L${W} ${H}L0 ${H}Z`} />
          <path className="hub-area-line" d={line} />
        </svg>
        <i style={{ top: `${(points[last][1] / H) * 100}%` }} />
      </div>
    </div>
  )
}
