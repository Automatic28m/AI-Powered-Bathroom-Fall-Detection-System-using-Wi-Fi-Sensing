// Loading / error / empty rows shared by the admin tables

const SKELETON_ROWS = 5
// Bar widths per row, so the skeleton doesn't look like one solid block
const WIDTHS = ['w-1/3', 'w-1/2', 'w-1/4', 'w-2/5', 'w-1/3']

/**
 * Grey pulsing rows shown while a table loads for the first time.
 * @param {{ colSpan: number }} props
 */
export function SkeletonRows({ colSpan }) {
  return Array.from({ length: SKELETON_ROWS }, (_, i) => (
    <tr key={i} aria-hidden="true">
      <td colSpan={colSpan} className="px-6 py-4">
        <div className="flex animate-pulse items-center gap-4">
          <div className="size-9 shrink-0 rounded-lg bg-subtle" />
          <div className={`h-3 rounded-full bg-subtle ${WIDTHS[i]}`} />
          <div className="ml-auto h-3 w-24 rounded-full bg-subtle" />
          <div className="hidden h-3 w-16 rounded-full bg-subtle sm:block" />
        </div>
      </td>
    </tr>
  ))
}

/**
 * @param {{ colSpan: number, loading: boolean, error: string, empty: boolean, emptyText: string }} props
 */
export default function TableStates({ colSpan, loading, error, empty, emptyText }) {
  let text = ''
  let tone = 'text-ink-subtle'
  if (error) {
    text = error
    tone = 'text-danger-strong'
  } else if (loading && empty) {
    return (
      <>
        <tr className="sr-only">
          <td colSpan={colSpan}>กำลังโหลด…</td>
        </tr>
        <SkeletonRows colSpan={colSpan} />
      </>
    )
  } else if (!loading && empty) text = emptyText
  if (!text) return null
  return (
    <tr>
      <td colSpan={colSpan} className={`px-6 py-10 text-center ${tone}`}>
        {text}
      </td>
    </tr>
  )
}

/** Table header cell class. Keep in one place so every table looks the same. */
export const TH = 'px-4 py-3 first:pl-6 last:pr-6'
/** Table body cell class */
export const TD = 'px-4 py-4 first:pl-6 last:pr-6'
