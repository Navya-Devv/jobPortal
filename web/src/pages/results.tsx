import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { api } from '../lib/api'
import { Card } from '../components/Card'
import { GapSummary, JobForGap } from '../components/GapSummary'

type Job = JobForGap & {
  link?: string
  city?: string
}

export default function Results(){
  const { query } = useRouter()
  const [items, setItems] = useState<Job[]>([])
  const [loading, setLoading] = useState(false)

  const userSkills = useMemo(
    () => String(query.skills || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean),
    [query.skills]
  )

  useEffect(() => {
    const run = async () => {
      if (!query.skills || !query.city) return
      setLoading(true)
      const payload = { city: String(query.city), skills: userSkills }
      const data = await api<{ items: Job[] }>('/live/search', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      setItems(data.items || [])
      setLoading(false)
    }
    run()
  }, [query.skills, query.city, userSkills])

  return (
    <main className="container py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">
          Live jobs in {String(query.city || '')}
        </h1>
        <div className="text-sm text-zinc-400">
          query: {userSkills.join(', ')}
        </div>
      </div>

      {/* GAP ANALYSIS */}
      <GapSummary userSkills={userSkills} jobs={items} topN={10} />

      {loading && <div>Loading…</div>}

      <div className="grid md:grid-cols-2 gap-4">
        {items.map((j, i) => (
          <Card key={i}>
            <div className="flex items-start justify-between">
              <div>
                <div className="text-lg font-semibold">{j.title}</div>
                <div className="text-sm text-zinc-400">
                  {j.company} • {j.city}
                </div>
              </div>
              {j.link && (
                <a className="btn" href={j.link} target="_blank" rel="noreferrer">
                  Apply
                </a>
              )}
            </div>
            <div className="text-xs text-zinc-500 mt-2">
              {/* snippet trimming is optional; adjust if you include it */}
            </div>
            {j.skill_overlap?.length ? (
              <div className="mt-2 text-xs">
                Overlap: {j.skill_overlap.slice(0, 12).join(', ')}
              </div>
            ) : null}
          </Card>
        ))}
      </div>
    </main>
  )
}
