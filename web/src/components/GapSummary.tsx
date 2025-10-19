import { useMemo } from "react"

export type JobForGap = {
  skill_overlap?: string[]
  title?: string
  company?: string
}

export function GapSummary({
  userSkills,
  jobs,
  topN = 10,
}: {
  userSkills: string[]
  jobs: JobForGap[]
  topN?: number
}) {
  // canonicalize once
  const declared = useMemo(
    () =>
      Array.from(
        new Set(
          userSkills
            .map((s) => s?.trim().toLowerCase())
            .filter((s): s is string => !!s)
        )
      ),
    [userSkills]
  )

  const { overlap, missingTop, coveragePct, perSkillCoverage } = useMemo(() => {
    const counts: Record<string, number> = {}
    let jobsWithAnyOverlap = 0

    for (const j of jobs) {
      const hits = (j.skill_overlap || []).map((s) => s.toLowerCase())
      if (hits.length) {
        if (hits.some((h) => declared.includes(h))) jobsWithAnyOverlap += 1
        for (const h of hits) counts[h] = (counts[h] || 0) + 1
      }
    }

    const overlap = declared.filter((s) => (counts[s] || 0) > 0)

    const missingTop = Object.entries(counts)
      .filter(([s]) => !declared.includes(s)) // not in user skills
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([skill, count]) => ({ skill, count }))

    const coveragePct = jobs.length
      ? Math.round((jobsWithAnyOverlap / jobs.length) * 100)
      : 0

    const perSkillCoverage = declared
      .map((s) => ({ skill: s, count: counts[s] || 0 }))
      .sort((a, b) => b.count - a.count)

    return { overlap, missingTop, coveragePct, perSkillCoverage }
  }, [jobs, declared, topN])

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="card">
        <div className="flex items-center justify-between mb-2">
          <div className="font-semibold">You already match</div>
          <div className="text-xs text-zinc-500">
            {coveragePct}% of jobs match ≥1 skill
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {overlap.length ? (
            overlap.map((s) => (
              <span key={s} className="badge">
                {s}
              </span>
            ))
          ) : (
            <span className="text-xs text-zinc-500">
              No overlap found yet
            </span>
          )}
        </div>

        {overlap.length > 0 && (
          <div className="mt-3 space-y-2">
            {perSkillCoverage.map(({ skill, count }) => (
              <div key={skill} className="text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">{skill}</span>
                  <span className="text-zinc-500">{count} postings</span>
                </div>
                <div className="h-1.5 bg-zinc-800 rounded">
                  <div
                    className="h-1.5 rounded"
                    style={{
                      width: `${
                        Math.min(
                          100,
                          (count /
                            Math.max(
                              1,
                              perSkillCoverage[0]?.count || 1
                            )) * 100
                        )
                      }%`,
                      background:
                        "linear-gradient(to right, #a1a1aa, #e4e4e7)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="font-semibold mb-2">Top skills to learn next</div>
        <ol className="text-sm list-decimal ml-5">
          {missingTop.length ? (
            missingTop.map((m, i) => (
              <li key={i}>
                {m.skill}{" "}
                <span className="text-xs text-zinc-500">
                  ({m.count} postings)
                </span>
              </li>
            ))
          ) : (
            <span className="text-xs text-zinc-500">
              Nothing obvious yet — try broader skills
            </span>
          )}
        </ol>
      </div>
    </div>
  )
}
