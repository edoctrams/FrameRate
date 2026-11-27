/* Loading skeleton for /movies/[id] (Next.js route-level loading UI). */
export default function Loading() {
  return (
    <main className="fr-page">
      <div className="animate-pulse">
        <div className="relative h-[60vh] min-h-[420px] w-full bg-[#151518]">
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/60 via-[#080808]/80 to-[#080808]" />

          <div className="relative mx-auto flex max-w-[1800px] gap-10 px-6 pt-20 lg:px-16">
            <div className="hidden h-[420px] w-[280px] shrink-0 rounded-2xl bg-[#252529] md:block" />

            <div className="flex-1 space-y-5 pt-6">
              <div className="h-4 w-40 rounded-full bg-[#252529]" />
              <div className="h-12 w-3/4 rounded-xl bg-[#252529]" />
              <div className="h-4 w-1/3 rounded-full bg-[#1c1c20]" />
              <div className="h-24 w-full max-w-xl rounded-2xl bg-[#1c1c20]" />
              <div className="flex gap-3">
                <div className="h-12 w-40 rounded-full bg-[#252529]" />
                <div className="h-12 w-36 rounded-full bg-[#1c1c20]" />
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1800px] px-6 pb-24 pt-16 lg:px-16 lg:pt-28">
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-10">
              <div className="fr-panel h-64 rounded-2xl" />
              <div className="h-40 rounded-2xl border border-[#252529] bg-[#151518]" />
            </div>
            <div className="h-64 rounded-2xl border border-[#252529] bg-[#151518]" />
          </div>
        </div>

        <span className="sr-only">Loading title details…</span>
      </div>
    </main>
  );
}