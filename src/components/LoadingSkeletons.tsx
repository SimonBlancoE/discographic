function SkeletonBlock({ className = '' }) {
  return <div className={`skeleton-shimmer rounded-3xl ${className}`.trim()} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <section className="grid gap-6 xl:grid-cols-[1.4fr_0.9fr]">
        <div className="glass-panel space-y-5 p-8">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-12 w-full max-w-2xl" />
          <SkeletonBlock className="h-5 w-full max-w-xl" />
          <div className="flex flex-wrap gap-3">
            <SkeletonBlock className="h-10 w-44 rounded-full" />
            <SkeletonBlock className="h-10 w-56 rounded-full" />
          </div>
        </div>
        <div className="glass-panel space-y-4 p-5">
          <SkeletonBlock className="h-5 w-32" />
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-3 w-full rounded-full" />
          <SkeletonBlock className="h-3 w-2/3" />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="glass-panel min-w-0 space-y-4 p-4">
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-6 w-full rounded-2xl" />
          </div>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="glass-panel space-y-4 p-5">
            <SkeletonBlock className="h-6 w-40" />
            <SkeletonBlock className="h-4 w-3/4" />
            <SkeletonBlock className="h-64 w-full rounded-2xl" />
          </div>
        ))}
      </section>
    </div>
  );
}

export function CollectionSkeleton({ table = false }: { table?: boolean }) {
  if (table) {
    return (
      <div aria-hidden="true" className="glass-panel divide-y divide-white/5 px-3">
        {Array.from({ length: 8 }, (_, row) => (
          <div key={row} className="grid grid-cols-[48px_1fr_1.5fr] items-center gap-4 py-2.5">
            <SkeletonBlock className="size-12 rounded-xl" />
            <SkeletonBlock className="h-4 w-2/3" />
            <SkeletonBlock className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="release-grid">
      {Array.from({ length: 8 }, (_, card) => (
        <div key={card} className="release-card">
          <SkeletonBlock className="aspect-square w-full rounded-none" />
          <div className="space-y-3 p-3">
            <SkeletonBlock className="h-4 w-4/5" />
            <SkeletonBlock className="h-3 w-1/2" />
            <SkeletonBlock className="h-8 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReleaseDetailSkeleton() {
  return (
    <div className="space-y-6">
      <SkeletonBlock className="h-5 w-40" />
      <section className="glass-panel grid gap-6 p-6 xl:grid-cols-[320px_1fr]">
        <SkeletonBlock className="min-h-[320px] w-full rounded-2xl" />
        <div className="space-y-4">
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="h-12 w-full max-w-xl" />
          <SkeletonBlock className="h-6 w-48" />
          <div className="grid gap-4 sm:grid-cols-2">
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
          <SkeletonBlock className="h-32 w-full rounded-2xl" />
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <SkeletonBlock key={index} className="h-24 w-full rounded-2xl" />
        ))}
      </section>
      <section className="glass-panel space-y-4 p-5">
        <SkeletonBlock className="h-8 w-44" />
        <SkeletonBlock className="h-64 w-full rounded-2xl" />
      </section>
    </div>
  );
}
