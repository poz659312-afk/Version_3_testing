import Link from 'next/link'
import { Pacifico } from 'next/font/google'
import { ArrowRight, Sparkles } from 'lucide-react'

const pacifico = Pacifico({
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
})

export default function Recap2026Entry({ compact = false }: { compact?: boolean }) {
  return (
    <section
      aria-labelledby="recap-2026-entry-title"
      className={compact ? '' : 'relative z-20 w-full px-4 py-8 sm:px-6'}
    >
      <div className={compact ? '' : 'mx-auto max-w-6xl'}>
        <Link
          href="/recap/2026"
          className="group relative block overflow-hidden rounded-[2rem] border border-amber-300/30 bg-gradient-to-r from-[#171106] via-[#3f2a03] to-[#071a12] p-6 text-white shadow-[0_24px_80px_rgba(0,0,0,0.28)] transition-[transform,border-color,box-shadow] duration-500 ease-out hover:-translate-y-1 hover:border-amber-300/60 hover:shadow-[0_30px_90px_rgba(250,204,21,0.16)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/50 sm:p-8"
        >
          <div aria-hidden="true" className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(250,204,21,0.34),transparent_68%)] transition-transform duration-700 ease-out group-hover:translate-x-[-18px] group-hover:translate-y-[14px] group-hover:scale-110" /><div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[180%] skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 ease-out group-hover:translate-x-[340%]" />
          <div aria-hidden="true" className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.26),transparent_68%)] transition-transform duration-700 ease-out group-hover:translate-x-[16px] group-hover:translate-y-[-12px] group-hover:scale-110" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.28em] text-amber-200">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span className="relative inline-block pb-1"><span className={`${pacifico.className} text-2xl normal-case tracking-normal text-amber-300`}>Chameleon</span><svg aria-hidden="true" viewBox="0 0 100 12" preserveAspectRatio="none" className="absolute -bottom-1 left-0 h-2 w-full overflow-visible text-amber-300"><path d="M1 8 C 22 2, 42 11, 64 6 S 91 2, 99 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset="1" className="transition-[stroke-dashoffset] duration-700 ease-out group-hover:[stroke-dashoffset:0]" /></svg></span>
                Wrapped 2026
              </p>
              <h2 id="recap-2026-entry-title" className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                Your Year in Color is ready.
              </h2>
              <p className="mt-2 max-w-2xl leading-relaxed text-white/70">
                Relive your quizzes, community moments, creations, persona, and the impact you made this year.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-amber-300 px-6 py-3.5 font-black text-black shadow-[0_12px_36px_rgba(250,204,21,0.24)] transition-[transform,background-color,box-shadow] duration-300 group-hover:-translate-y-0.5 group-hover:bg-amber-200 group-hover:shadow-[0_16px_42px_rgba(250,204,21,0.34)] group-active:scale-95 sm:self-center">
              Reveal my 2026
              <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </div>
        </Link>
      </div>
    </section>
  )
}
