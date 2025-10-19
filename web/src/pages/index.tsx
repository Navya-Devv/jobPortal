import Link from 'next/link'

export default function Home() {
  return (
    <main className="container py-10 space-y-6">
      <h1 className="text-3xl font-bold">Job Market Intelligence</h1>
      <div className="grid sm:grid-cols-1 gap-4">
        <Link className="card" href="/seeker">
          <h2 className="text-xl font-semibold">Find Jobs & Insights →</h2>
          <p>Enter your skills, see real jobs, gap analysis, and live market charts.</p>
        </Link>
      </div>
    </main>
  )
}
