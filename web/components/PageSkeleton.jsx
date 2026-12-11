// Shown inside the AppShell while the next page loads (app/*/loading.js)
export default function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="กำลังโหลด">
      <div className="space-y-2">
        <div className="h-8 w-56 rounded-xl bg-line" />
        <div className="h-4 w-80 max-w-full rounded-full bg-line/70" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sedap-card h-28" />
        ))}
      </div>
      <div className="sedap-card h-80" />
    </div>
  )
}
