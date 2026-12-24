export default function RecapLoading() {
  return (
    <main className="fixed inset-0 z-[120] flex items-center justify-center bg-[#090909] px-6 text-center text-white">
      <div>
        <div className="mx-auto h-16 w-16 animate-pulse rounded-full bg-gradient-to-br from-amber-300 via-emerald-300 to-cyan-300 shadow-[0_0_70px_rgba(250,204,21,0.45)]" />
        <h1 className="mt-7 text-3xl font-black">Gathering your colors…</h1>
        <p className="mt-2 text-white/60">Quizzes, community, creations, and impact.</p>
      </div>
    </main>
  )
}
