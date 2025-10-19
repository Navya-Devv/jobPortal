import { useEffect, useMemo, useState } from 'react'
import { Card } from '../components/Card'
import { GapSummary, JobForGap } from '../components/GapSummary'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts'

// ======= Applied Job Management =======
type AppliedJob = {
  id: string
  title?: string
  company?: string
  city?: string
  link?: string
  source?: string
  posted_at?: string
  saved_at: string
  salary_min?: number
  salary_max?: number
  skills?: string[]
}

const APPLIED_KEY = 'ji.applied.v2'

const safeJSON = <T,>(s: string | null, fallback: T): T => {
  try { return s ? JSON.parse(s) : fallback } catch { return fallback }
}

const getAppliedMap = () => safeJSON<Record<string, AppliedJob>>(
  typeof window === 'undefined' ? null : localStorage.getItem(APPLIED_KEY), {}
)

const setAppliedMap = (m: Record<string, AppliedJob>) => {
  if (typeof window !== 'undefined') localStorage.setItem(APPLIED_KEY, JSON.stringify(m))
}

const keyFor = (j: { title?: string; company?: string; link?: string }) =>
  [j.title || '', j.company || '', j.link || ''].join(' | ').toLowerCase()

const isApplied = (j: any) => !!getAppliedMap()[keyFor(j)]

const markApplied = (j: any) => {
  const m = getAppliedMap()
  m[keyFor(j)] = {
    id: keyFor(j),
    title: j.title,
    company: j.company,
    city: j.city,
    link: j.link,
    source: j.source,
    posted_at: j.posted_at,
    saved_at: new Date().toISOString(),
    salary_min: j.salary_min,
    salary_max: j.salary_max,
    skills: j.skill_overlap || j.skills || []
  }
  setAppliedMap(m)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ji-applied-changed'))
}

// ======= Job Type =======
type Job = JobForGap & {
  link?: string
  city?: string
  posted_at?: string
  salary_min?: number
  salary_max?: number
  exp_bucket?: 'fresher'|'junior'|'mid'|'senior'|'lead'
  _score?: number
  source?: 'jooble' | 'adzuna' | 'internal'
  description?: string
  requirements?: string[]
}

type KV = { k: string; v: number }
type SkillRecommendation = {
  skill: string
  reason: string
  difficulty: 'easy' | 'medium' | 'hard'
  marketDemand: string
  salaryIncrease: number
  currentJobs: number
}

// ======= API Call Function =======
async function searchJobsAPI(searchParams: {
  city: string
  skills: string[]
  experience: string
  worked_as: string
}): Promise<{ items: Job[] }> {
  try {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"

    const response = await fetch(`${API_URL}/live/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...searchParams,
        sources: ["jooble", "adzuna"],
        include_salary: true,
        include_description: true,
        sort_by: "posted_date",
        limit: 50,
      }),
    })

    if (!response.ok) {
      throw new Error(`Search failed: ${response.status} ${response.statusText}`)
    }

    return await response.json()
  } catch (error) {
    console.error("API call failed:", error)
    return { items: [] }
  }
}

// ======= Skill Recommendation Engine =======
const generateSkillRecommendations = (userSkills: string[], jobs: Job[]): SkillRecommendation[] => {
  const skillsLower = userSkills.map(s => s.toLowerCase())
  const allJobSkills = jobs.flatMap(j => j.skill_overlap || []).map(s => s.toLowerCase())
  const skillCounts: Record<string, number> = {}
  
  allJobSkills.forEach(skill => {
    skillCounts[skill] = (skillCounts[skill] || 0) + 1
  })

  const recommendations: SkillRecommendation[] = []
  
  const techRecommendations: Record<string, SkillRecommendation[]> = {
    'javascript': [
      { skill: 'TypeScript', reason: 'Type safety is becoming industry standard, 40% salary boost', difficulty: 'easy', marketDemand: 'Very High', salaryIncrease: 40, currentJobs: skillCounts['typescript'] || 0 },
      { skill: 'Node.js', reason: 'Full-stack development opportunities with JavaScript knowledge', difficulty: 'easy', marketDemand: 'High', salaryIncrease: 35, currentJobs: skillCounts['nodejs'] || skillCounts['node.js'] || 0 }
    ],
    'react': [
      { skill: 'Next.js', reason: 'Modern React framework, very popular for production apps', difficulty: 'easy', marketDemand: 'Very High', salaryIncrease: 30, currentJobs: skillCounts['nextjs'] || skillCounts['next.js'] || 0 },
      { skill: 'React Native', reason: 'Mobile development using your React skills', difficulty: 'medium', marketDemand: 'High', salaryIncrease: 45, currentJobs: skillCounts['react native'] || 0 }
    ],
    'python': [
      { skill: 'Machine Learning', reason: 'AI/ML is the highest paying tech skill, massive demand', difficulty: 'hard', marketDemand: 'Very High', salaryIncrease: 70, currentJobs: skillCounts['machine learning'] || skillCounts['ml'] || 0 },
      { skill: 'Django', reason: 'Popular Python web framework for rapid development', difficulty: 'medium', marketDemand: 'High', salaryIncrease: 25, currentJobs: skillCounts['django'] || 0 }
    ]
  }

  skillsLower.forEach(skill => {
    const recs = techRecommendations[skill]
    if (recs) recommendations.push(...recs)
  })

  const universalSkills: SkillRecommendation[] = [
    { skill: 'AWS', reason: 'Cloud skills essential, 80% companies use AWS', difficulty: 'medium', marketDemand: 'Very High', salaryIncrease: 50, currentJobs: skillCounts['aws'] || 0 },
    { skill: 'Docker', reason: 'Container technology used everywhere', difficulty: 'medium', marketDemand: 'High', salaryIncrease: 35, currentJobs: skillCounts['docker'] || 0 },
    { skill: 'Kubernetes', reason: 'Container orchestration, DevOps essential', difficulty: 'hard', marketDemand: 'Very High', salaryIncrease: 60, currentJobs: skillCounts['kubernetes'] || skillCounts['k8s'] || 0 }
  ]

  recommendations.push(...universalSkills)
  
  const seen = new Set<string>()
  return recommendations
    .filter(rec => {
      if (seen.has(rec.skill.toLowerCase()) || skillsLower.includes(rec.skill.toLowerCase())) {
        return false
      }
      seen.add(rec.skill.toLowerCase())
      return true
    })
    .sort((a, b) => b.salaryIncrease - a.salaryIncrease)
    .slice(0, 8)
}

// ======= Main Component =======
export default function Seeker() {
  // State management
  const [skills, setSkills] = useState('react,nextjs,javascript')
  const [city, setCity] = useState('Bengaluru')
  const [workedAs, setWorkedAs] = useState('')
  const [exp, setExp] = useState<'any'|'fresher'|'0-2'|'1-3'|'2-5'|'5-8'|'8+'>('any')
  const [activeTab, setActiveTab] = useState<'jobs'|'skills'|'trends'|'applied'|'analytics'>('jobs')
  
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Applied jobs state
  const [_appliedTick, setAppliedTick] = useState(0)
  
  useEffect(() => {
    const h = () => setAppliedTick(t => t + 1)
    if (typeof window !== 'undefined') {
      window.addEventListener('ji-applied-changed', h)
      return () => window.removeEventListener('ji-applied-changed', h)
    }
  }, [])

  const userSkills = useMemo(
    () => skills.split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
    [skills]
  )

  const appliedJobs = useMemo(() => {
    return Object.values(getAppliedMap()).sort((a, b) => 
      new Date(b.saved_at).getTime() - new Date(a.saved_at).getTime()
    )
  }, [_appliedTick])

  // Chart data calculations
  const salaryTrends = useMemo<KV[]>(() => {
    const monthlyData: Record<string, {sum: number, count: number}> = {}
    
    jobs.forEach(job => {
      if (!job.posted_at || (!job.salary_min && !job.salary_max)) return
      
      const date = new Date(job.posted_at)
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const avgSalary = ((job.salary_min || 0) + (job.salary_max || job.salary_min || 0)) / 2
      
      if (!monthlyData[monthKey]) monthlyData[monthKey] = {sum: 0, count: 0}
      monthlyData[monthKey].sum += avgSalary
      monthlyData[monthKey].count += 1
    })
    
    return Object.entries(monthlyData)
      .map(([month, {sum, count}]) => ({
        k: month,
        v: Math.round((sum / count) / 100000 * 10) / 10 // Convert to LPA
      }))
      .sort((a, b) => a.k.localeCompare(b.k))
  }, [jobs])

  const jobOpeningsTrends = useMemo<KV[]>(() => {
    const monthlyOpenings: Record<string, number> = {}
    
    jobs.forEach(job => {
      if (!job.posted_at) return
      const date = new Date(job.posted_at)
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      monthlyOpenings[monthKey] = (monthlyOpenings[monthKey] || 0) + 1
    })
    
    return Object.entries(monthlyOpenings)
      .map(([month, count]) => ({ k: month, v: count }))
      .sort((a, b) => a.k.localeCompare(b.k))
  }, [jobs])

  const locationDistribution = useMemo(() => {
    const cityCount: Record<string, number> = {}
    jobs.forEach(job => {
      const location = job.city || 'Unknown'
      cityCount[location] = (cityCount[location] || 0) + 1
    })
    
    return Object.entries(cityCount)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
  }, [jobs])

  const skillRecommendations = useMemo(() => 
    generateSkillRecommendations(userSkills, jobs), 
    [userSkills, jobs]
  )

  // Search function using your existing API
  async function load() {
    if (!skills.trim()) {
      setError('Please enter at least one skill')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const data = await searchJobsAPI({
        city,
        skills: userSkills,
        experience: exp,
        worked_as: workedAs
      })

      // Calculate job scores and sort by most recent
      const jobsWithScores = (data.items || []).map(job => ({
        ...job,
        _score: calculateJobScore(job, userSkills),
        source: job.source || 'internal'
      }))

      const sortedJobs = jobsWithScores.sort((a, b) => {
        const dateA = new Date(a.posted_at || 0).getTime()
        const dateB = new Date(b.posted_at || 0).getTime()
        return dateB - dateA
      })

      setJobs(sortedJobs)

    } catch (e: any) {
      console.error(e)
      setError(e?.message || 'Failed to search jobs')
      setJobs([])
    } finally {
      setLoading(false)
    }
  }

  // Helper function to calculate job relevance score
  const calculateJobScore = (job: Job, userSkills: string[]): number => {
    let score = 0
    const jobSkills = (job.skill_overlap || []).map(s => s.toLowerCase())
    const titleWords = job.title?.toLowerCase().split(' ') || []
    
    // Score based on skill overlap
    userSkills.forEach(userSkill => {
      if (jobSkills.some(jobSkill => jobSkill.includes(userSkill) || userSkill.includes(jobSkill))) {
        score += 30
      }
      if (titleWords.some(word => word.includes(userSkill) || userSkill.includes(word))) {
        score += 20
      }
    })
    
    // Boost score for recent jobs
    if (job.posted_at) {
      const daysSince = Math.floor((Date.now() - new Date(job.posted_at).getTime()) / (1000 * 60 * 60 * 24))
      if (daysSince <= 7) score += 15
      else if (daysSince <= 30) score += 10
    }
    
    return Math.min(score, 100)
  }

  const levelColor = (lvl?: Job['exp_bucket']) => ({
    fresher: 'bg-emerald-900/50 text-emerald-300 border-emerald-800',
    junior:  'bg-sky-900/50 text-sky-300 border-sky-800',
    mid:     'bg-zinc-900/50 text-zinc-300 border-zinc-800',
    senior:  'bg-violet-900/50 text-violet-300 border-violet-800',
    lead:    'bg-amber-900/50 text-amber-300 border-amber-800',
  }[lvl || 'mid'])

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D', '#FFC658', '#FF7C7C']

  return (
    <main className="container py-8 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          🚀 Enhanced Job Seeker Dashboard
        </h1>
        <div className="text-sm text-zinc-400">
          {appliedJobs.length} applications • {jobs.length} jobs found
        </div>
      </div>

      {/* Search Filters */}
      <Card>
        <div className="grid gap-4 md:grid-cols-4">
          <input 
            className="input md:col-span-2"
            placeholder="Skills (comma separated) e.g., react,nextjs,typescript"
            value={skills} 
            onChange={e => setSkills(e.target.value)} 
          />
          <input 
            className="input"
            placeholder="Worked as (e.g., Frontend Engineer)"
            value={workedAs} 
            onChange={e => setWorkedAs(e.target.value)} 
          />
          <div className="flex gap-3">
            <select className="input flex-1" value={city} onChange={e => setCity(e.target.value)}>
              {['Bengaluru','Hyderabad','Pune','Mumbai','Delhi','Chennai','Kolkata','Gurgaon','Noida'].map(c => 
                <option key={c} value={c}>{c}</option>
              )}
            </select>
            <select className="input flex-1" value={exp} onChange={e => setExp(e.target.value as any)}>
              <option value="any">Any Experience</option>
              <option value="fresher">Fresher</option>
              <option value="0-2">0-2 years</option>
              <option value="1-3">1-3 years</option>
              <option value="2-5">2-5 years</option>
              <option value="5-8">5-8 years</option>
              <option value="8+">8+ years</option>
            </select>
          </div>
        </div>
        <div className="flex gap-3 mt-4">
          <button className="btn bg-gradient-to-r from-blue-500 to-purple-600" onClick={load} disabled={loading}>
            {loading ? '🔍 Searching...' : '🚀 Search Jobs'}
          </button>
          <button className="btn border-zinc-600" onClick={() => {
            setSkills(''); setWorkedAs(''); setExp('any'); setJobs([])
          }}>
            🗑️ Clear
          </button>
        </div>
      </Card>

      {/* Tab Navigation */}
      <div className="flex space-x-1 bg-zinc-800 p-1 rounded-lg">
        {[
          { key: 'jobs', label: '📋 Jobs', count: jobs.length },
          { key: 'skills', label: '🎯 Skills', count: skillRecommendations.length },
          { key: 'trends', label: '📈 Trends', count: salaryTrends.length },
          { key: 'applied', label: '📝 Applied', count: appliedJobs.length },
          { key: 'analytics', label: '📊 Analytics', count: locationDistribution.length }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`flex-1 py-3 px-4 rounded-md font-medium transition-all ${
              activeTab === tab.key 
                ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white' 
                : 'text-zinc-400 hover:text-white hover:bg-zinc-700'
            }`}
          >
            {tab.label} {tab.count > 0 && <span className="ml-1 text-xs">({tab.count})</span>}
          </button>
        ))}
      </div>

      {loading && (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <div className="text-lg">🔍 Searching across job portals...</div>
        </div>
      )}

      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 text-red-300">
          ⚠️ {error}
        </div>
      )}

      {/* Jobs Tab */}
      {activeTab === 'jobs' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <GapSummary userSkills={userSkills} jobs={jobs} topN={10} />
            
            {jobs.map((job, i) => {
              const applied = isApplied(job)
              return (
                <Card key={i}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="text-xl font-semibold text-white">{job.title}</div>
                      <div className="text-blue-400 font-medium">{job.company} • {job.city}</div>
                      
                      {job.exp_bucket && (
                        <span className={`inline-block mt-2 text-xs border rounded-full px-3 py-1 ${levelColor(job.exp_bucket)}`}>
                          {job.exp_bucket}
                        </span>
                      )}
                      
                      {job.description && (
                        <p className="text-sm text-zinc-400 mt-2">{job.description.slice(0, 150)}...</p>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-3">
                      {job._score && (
                        <div className="text-xs text-zinc-500 text-right">
                          <div>Match</div>
                          <div className="font-bold">{Math.round(job._score)}%</div>
                        </div>
                      )}
                      
                      {job.source && (
                        <span className="text-xs px-2 py-1 bg-zinc-700 rounded capitalize">
                          {job.source}
                        </span>
                      )}
                      
                      {job.link && (
                        <button
                          className={`btn transition-all ${applied 
                            ? 'bg-green-900/30 border-green-500 text-green-300 cursor-not-allowed' 
                            : 'bg-gradient-to-r from-green-500 to-blue-500 hover:scale-105'
                          }`}
                          onClick={() => {
                            if (!applied) {
                              window.open(job.link, '_blank', 'noopener')
                              markApplied(job)
                            }
                          }}
                          disabled={applied}
                        >
                          {applied ? '✅ Applied' : '🚀 Apply Now'}
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {(job.salary_min || job.salary_max) && (
                    <div className="text-green-400 font-medium mt-2">
                      ₹{Math.round((job.salary_min || 0) / 100000 * 10) / 10}
                      {job.salary_max && job.salary_max !== job.salary_min && 
                        ` - ${Math.round(job.salary_max / 100000 * 10) / 10}`
                      } LPA
                    </div>
                  )}
                  
                  {job.posted_at && (
                    <div className="text-xs text-zinc-500 mt-2">
                      📅 Posted {new Date(job.posted_at).toLocaleDateString()}
                    </div>
                  )}
                  
                  {job.skill_overlap?.length && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {job.skill_overlap.slice(0, 8).map((skill, idx) => (
                        <span key={idx} className="px-2 py-1 bg-blue-900/30 text-blue-300 rounded-full text-xs">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </Card>
              )
            })}
            
            {!loading && jobs.length === 0 && (
              <Card>
                <div className="text-center py-12">
                  <div className="text-6xl mb-4">🔍</div>
                  <h3 className="text-xl font-semibold mb-2">No jobs found</h3>
                  <p className="text-zinc-400 mb-4">Try different skills or location filters</p>
                  <button 
                    className="btn bg-gradient-to-r from-blue-500 to-purple-600"
                    onClick={() => load()}
                  >
                    🔄 Retry Search
                  </button>
                </div>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card>
              <div className="grid grid-cols-2 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-blue-400">{jobs.length}</div>
                  <div className="text-sm text-zinc-400">Total Jobs</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-green-400">{appliedJobs.length}</div>
                  <div className="text-sm text-zinc-400">Applied</div>
                </div>
              </div>
            </Card>

            {salaryTrends.length > 0 && (
              <Card>
                <div className="mb-3 font-semibold">💰 Salary Trends</div>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={salaryTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="k" stroke="#9CA3AF" />
                    <YAxis stroke="#9CA3AF" />
                    <Tooltip />
                    <Line type="monotone" dataKey="v" stroke="#3B82F6" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Skills Tab */}
      {activeTab === 'skills' && (
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">🎯 Skill Recommendations</h2>
            <p className="text-zinc-400">Based on your skills and market demand</p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {skillRecommendations.map((rec, idx) => (
              <Card key={idx}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-purple-400">{rec.skill}</h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                      rec.difficulty === 'easy' ? 'bg-green-900/30 text-green-300' :
                      rec.difficulty === 'medium' ? 'bg-yellow-900/30 text-yellow-300' :
                      'bg-red-900/30 text-red-300'
                    }`}>
                      {rec.difficulty.toUpperCase()}
                    </span>
                  </div>
                  
                  <p className="text-sm text-zinc-300">{rec.reason}</p>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-zinc-400">Market Demand:</span>
                      <span className="text-xs font-bold text-blue-400">{rec.marketDemand}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-zinc-400">Salary Boost:</span>
                      <span className="text-xs font-bold text-green-400">+{rec.salaryIncrease}%</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-zinc-400">Current Jobs:</span>
                      <span className="text-xs font-bold text-orange-400">{rec.currentJobs}</span>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Trends Tab */}
      {activeTab === 'trends' && (
        <div className="space-y-6">
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">📈 Market Trends</h2>
            <p className="text-zinc-400">Data from search results</p>
          </div>
          
          <div className="grid lg:grid-cols-2 gap-6">
            {salaryTrends.length > 0 && (
              <Card>
                <div className="mb-4 font-semibold text-lg">💰 Salary Trends (LPA)</div>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={salaryTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="k" stroke="#9CA3AF" />
                    <YAxis stroke="#9CA3AF" />
                    <Tooltip />
                    <Line type="monotone" dataKey="v" stroke="#3B82F6" strokeWidth={3} />
                  </LineChart>
                </ResponsiveContainer>
              </Card>
            )}

            {jobOpeningsTrends.length > 0 && (
              <Card>
                <div className="mb-4 font-semibold text-lg">📊 Job Openings by Month</div>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={jobOpeningsTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="k" stroke="#9CA3AF" />
                    <YAxis stroke="#9CA3AF" />
                    <Tooltip />
                    <Bar dataKey="v" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Applied Tab */}
      {activeTab === 'applied' && (
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">📝 Applied Jobs</h2>
            <p className="text-zinc-400">Track your applications</p>
          </div>
          
          <div className="grid gap-4">
            {appliedJobs.map((job, idx) => (
              <Card key={idx}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="text-lg font-semibold text-white">{job.title}</div>
                    <div className="text-blue-400">{job.company} • {job.city}</div>
                    
                    {(job.salary_min || job.salary_max) && (
                      <div className="text-green-400 mt-1">
                        ₹{Math.round((job.salary_min || 0) / 100000 * 10) / 10}
                        {job.salary_max && job.salary_max !== job.salary_min && 
                          ` - ${Math.round(job.salary_max / 100000 * 10) / 10}`
                        } LPA
                      </div>
                    )}
                    
                    {job.skills && job.skills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {job.skills.slice(0, 6).map((skill, i) => (
                          <span key={i} className="px-2 py-1 bg-blue-900/30 text-blue-300 rounded text-xs">
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  <div className="text-right text-sm text-zinc-400">
                    <div>Applied on</div>
                    <div>{new Date(job.saved_at).toLocaleDateString()}</div>
                    {job.link && (
                      <button 
                        className="btn mt-2 text-xs"
                        onClick={() => window.open(job.link, '_blank')}
                      >
                        View Job
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
            
            {appliedJobs.length === 0 && (
              <Card>
                <div className="text-center py-12">
                  <div className="text-6xl mb-4">📝</div>
                  <h3 className="text-xl font-semibold mb-2">No applications yet</h3>
                  <p className="text-zinc-400 mb-4">Start applying to jobs to track them here</p>
                  <button 
                    className="btn bg-gradient-to-r from-blue-500 to-purple-600"
                    onClick={() => setActiveTab('jobs')}
                  >
                    Browse Jobs
                  </button>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">📊 Job Analytics</h2>
            <p className="text-zinc-400">Market insights</p>
          </div>
          
          <div className="grid lg:grid-cols-2 gap-6">
            {locationDistribution.length > 0 && (
              <Card>
                <div className="mb-4 font-semibold text-lg">🌍 Jobs by Location</div>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={locationDistribution}
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                      label={({name, percent}) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                    >
                      {locationDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            )}

            <Card>
              <div className="mb-4 font-semibold text-lg">📈 Key Metrics</div>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-zinc-800/50 rounded">
                  <span>Total Jobs</span>
                  <span className="text-xl font-bold text-blue-400">{jobs.length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-zinc-800/50 rounded">
                  <span>Applications</span>
                  <span className="text-xl font-bold text-green-400">{appliedJobs.length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-zinc-800/50 rounded">
                  <span>Application Rate</span>
                  <span className="text-xl font-bold text-purple-400">
                    {jobs.length > 0 ? Math.round((appliedJobs.length / jobs.length) * 100) : 0}%
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 bg-zinc-800/50 rounded">
                  <span>Avg Salary</span>
                  <span className="text-xl font-bold text-orange-400">
                    {jobs.length > 0 ? Math.round(
                      jobs.filter(j => j.salary_min).reduce((acc, j) => acc + (j.salary_min || 0), 0) / 
                      Math.max(jobs.filter(j => j.salary_min).length, 1) / 100000 * 10
                    ) / 10 : 0} LPA
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </main>
  )
}