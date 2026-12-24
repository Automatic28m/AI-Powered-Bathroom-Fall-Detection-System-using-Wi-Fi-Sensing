// Shown inside the AppShell while the next page loads (app/*/loading.js)
export default function PageSkeleton() {
  return (
    <div className="hub-skeleton animate-pulse space-y-4" aria-busy="true" aria-label="กำลังโหลด">
      <div className="space-y-3 pb-14 pt-8">
        <div className="h-9 w-56 rounded-xl bg-line" />
        <div className="h-4 w-80 max-w-full rounded-full bg-line/70" />
      </div>
      <div className="sedap-card h-[28rem]" />
    </div>
  )
}
