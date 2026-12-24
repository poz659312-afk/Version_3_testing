import type { Metadata } from 'next'
import Link from 'next/link'
import { Pacifico } from 'next/font/google'
import { ArrowRight, Lock, Sparkles } from 'lucide-react'
import { buildDemoRecap } from '@/lib/recap-2026'
import { getRecap2026 } from '@/lib/recap-2026-server'
import RecapExperience from './RecapExperience'

const pacifico = Pacifico({
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
})

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Chameleon Wrapped 2026',
  description: 'Your year in color: quizzes, community, creation, and your impact on Chameleon.',
}

export default async function Recap2026Page({
  searchParams,
}: {
  searchParams?: { demo?: string; scene?: string }
}) {
  const sceneParam = Number(searchParams?.scene)
  const initialScene = Number.isFinite(sceneParam) ? Math.max(0, sceneParam) : 0

  if (searchParams?.demo === '1' || searchParams?.demo === 'low') {
    return (
      <RecapExperience
        data={buildDemoRecap(searchParams.demo === 'low' ? 'low' : 'demo')}
        initialScene={initialScene}
      />
    )
  }

  const data = await getRecap2026()
  if (data) return <RecapExperience data={data} initialScene={initialScene} />

  return (
    <main className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-[#090909] px-5 text-white">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_75%_15%,rgba(250,204,21,0.32),transparent_34%),radial-gradient(circle_at_15%_85%,rgba(52,211,153,0.2),transparent_36%)]" />
      <section className="relative w-full max-w-xl rounded-[2rem] border border-white/15 bg-white/[0.07] p-8 text-center shadow-2xl backdrop-blur-2xl sm:p-12">
        <p className={`${pacifico.className} text-4xl text-amber-300`}>Chameleon</p>
        <div className="mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-300/15 text-amber-200">
          <Lock className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-4xl font-black tracking-tight">Your 2026 is waiting.</h1>
        <p className="mt-4 text-lg leading-relaxed text-white/70">
          Sign in to see your quizzes, community moments, creations, persona, and the color you added to Chameleon.
        </p>
        <Link
          href="/auth/signin?next=%2Frecap%2F2026"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-amber-300 px-7 py-3.5 font-black text-black transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/60"
        >
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          Sign in to reveal my year
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
        <p className="mt-5 text-sm text-white/50">
          Want a preview first?{' '}
          <Link href="/recap/2026?demo=1" className="font-bold text-amber-200 underline-offset-4 hover:underline">
            Open the clearly labeled demo
          </Link>
          .
        </p>
      </section>
    </main>
  )
}
