// Heading of every page except the dashboards: title and subtitle on the picture, then a
// row with a short note on the left and the page's buttons on the right (app/hub.css .hub-ph)

/**
 * @param {{
 *   title: string,
 *   subtitle?: React.ReactNode,
 *   note?: React.ReactNode,
 *   children?: React.ReactNode,
 * }} props  children: the buttons
 */
export default function PageHeader({ title, subtitle, note, children }) {
  return (
    <>
      <header className="hub-ph">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {(note || children) && (
        <div className="hub-pagebar">
          {note && <span className="hub-note">{note}</span>}
          {children && <div className="hub-acts">{children}</div>}
        </div>
      )}
    </>
  )
}
