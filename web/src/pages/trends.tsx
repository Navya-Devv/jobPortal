import { useEffect, useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, ResponsiveContainer
} from 'recharts'

type KV = { k: string; v: number }
type TopCo = { canonical_name: string; count: number }

function toPairs(obj: Record<string, number | string> | undefined): KV[] {
  if (!obj) return []
  return Object.entries(obj)
    .map(([k, v]) => ({ k, v: Number(v) }))
    .sort((a, b) => a.k.localeCompare(b.k))
}

// Simple API function - replace this with your actual implementation
async function apiCall<T>(endpoint: string): Promise<T> {
  try {
    const response = await fetch(endpoint, {
      headers: {
        'Content-Type': 'application/json',
      }
    })
    
    if (!response.ok) {
      throw new Error(`API error: ${response.statusText}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('API call failed:', error)
    throw error
  }
}

export default function Trends() {
  const [city, setCity] = useState('Bengaluru')
  const [role, setRole] = useState('Software Engineer')
  const [hist, setHist] = useState<KV[]>([])
  const [series, setSeries] = useState<KV[]>([])
  const [topco, setTopco] = useState<TopCo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    
    try {
      const url = `/trends/market?city=${encodeURIComponent(city)}&role=${encodeURIComponent(role)}`
      const data = await apiCall<any>(url)
      
      setHist(toPairs(data.salary_histogram))
      setSeries(toPairs(data.salary_history))
      setTopco(data.top_companies || [])
    } catch (err: any) {
      console.error('Failed to load trends:', err)
      setError(err.message || 'Failed to load market trends')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { 
    load() 
  }, [])

  return (
    <main className="container py-8 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Market Trends (Live)</h1>
        <div className="text-sm text-zinc-400">
          Real-time data from Adzuna API
        </div>
      </div>

      <div className="card flex gap-3">
        <select 
          className="input w-60" 
          value={city} 
          onChange={e => setCity(e.target.value)}
          disabled={loading}
        >
          {['Bengaluru','Hyderabad','Pune','Mumbai','NCR','Chennai'].map(c => 
            <option key={c} value={c}>{c}</option>
          )}
        </select>
        <select 
          className="input w-80" 
          value={role} 
          onChange={e => setRole(e.target.value)}
          disabled={loading}
        >
          {['Software Engineer','Frontend Engineer','Data Analyst','Data Engineer','ML Engineer','Product Manager']
            .map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <button 
          className="btn" 
          onClick={load}
          disabled={loading}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 text-red-300">
          ⚠️ {error}
        </div>
      )}

      {loading && (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <div className="text-lg">Loading market trends...</div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <div className="mb-2 font-semibold">Salary History (LPA over time)</div>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="k" stroke="#9CA3AF" />
              <YAxis stroke="#9CA3AF" />
              <Tooltip 
                contentStyle={{backgroundColor: '#1F2937', border: '1px solid #374151'}}
                labelStyle={{color: '#F3F4F6'}}
              />
              <Line 
                type="monotone" 
                dataKey="v" 
                stroke="#3B82F6" 
                strokeWidth={2}
                dot={{fill: '#3B82F6', strokeWidth: 2, r: 4}}
              />
            </LineChart>
          </ResponsiveContainer>
          {series.length === 0 && !loading && (
            <div className="text-center py-8 text-zinc-400">
              No salary history data available
            </div>
          )}
        </div>

        <div className="card">
          <div className="mb-2 font-semibold">Salary Distribution (LPA ranges)</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={hist}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="k" stroke="#9CA3AF" />
              <YAxis stroke="#9CA3AF" />
              <Tooltip 
                contentStyle={{backgroundColor: '#1F2937', border: '1px solid #374151'}}
                labelStyle={{color: '#F3F4F6'}}
              />
              <Bar 
                dataKey="v" 
                fill="#10B981"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
          {hist.length === 0 && !loading && (
            <div className="text-center py-8 text-zinc-400">
              No salary distribution data available
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="mb-4 font-semibold">
          Top Hiring Companies 
          <span className="text-sm font-normal text-zinc-400 ml-2">
            ({topco.length} companies found)
          </span>
        </div>
        {topco.length > 0 ? (
          <ul className="text-sm grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {topco.map((c: TopCo, i: number) => (
              <li key={i} className="flex justify-between items-center p-3 bg-zinc-800/30 rounded-lg">
                <span className="font-medium">{c.canonical_name}</span>
                <span className="text-blue-400 font-semibold">{c.count} openings</span>
              </li>
            ))}
          </ul>
        ) : !loading ? (
          <div className="text-center py-8 text-zinc-400">
            No company data available for {role} in {city}
          </div>
        ) : null}
      </div>

      {/* Additional Market Insights */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card text-center">
          <div className="text-2xl font-bold text-blue-400">
            {series.length > 0 ? series[series.length - 1]?.v || 0 : 0}
          </div>
          <div className="text-sm text-zinc-400">Latest Avg Salary (LPA)</div>
        </div>
        
        <div className="card text-center">
          <div className="text-2xl font-bold text-green-400">
            {hist.reduce((sum: number, item: KV) => sum + item.v, 0)}
          </div>
          <div className="text-sm text-zinc-400">Total Job Postings</div>
        </div>
        
        <div className="card text-center">
          <div className="text-2xl font-bold text-purple-400">
            {topco.reduce((sum: number, company: TopCo) => sum + company.count, 0)}
          </div>
          <div className="text-sm text-zinc-400">Company Openings</div>
        </div>
      </div>

      {/* Market Summary */}
      {(series.length > 0 || hist.length > 0) && (
        <div className="card">
          <div className="mb-4 font-semibold">Market Summary</div>
          <div className="grid md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium mb-2">Salary Insights</h4>
              <ul className="space-y-1 text-zinc-300">
                {series.length > 1 && (
                  <li>
                    • Salary trend: {
                      series[series.length - 1]?.v > series[series.length - 2]?.v ? 
                      '📈 Increasing' : '📉 Decreasing'
                    }
                  </li>
                )}
                {hist.length > 0 && (
                  <li>
                    • Salary range: {Math.min(...hist.map((h: KV) => h.v))} - {Math.max(...hist.map((h: KV) => h.v))} LPA
                  </li>
                )}
              </ul>
            </div>
            <div>
              <h4 className="font-medium mb-2">Market Activity</h4>
              <ul className="space-y-1 text-zinc-300">
                <li>• {topco.length} companies actively hiring</li>
                <li>• {role} opportunities in {city}</li>
                {topco.length > 0 && (
                  <li>• Top employer: {topco[0]?.canonical_name}</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}