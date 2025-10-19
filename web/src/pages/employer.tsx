import { useEffect, useState } from 'react'
// employer.tsx
import { api } from '../lib/api'



import { Card } from '../components/Card'

export default function Employer(){
  const [city, setCity] = useState('Bengaluru')
  const [items, setItems] = useState<any[]>([])

  async function load(){
    const data = await api<{items:any[]}>(`/trends/skills?city=${encodeURIComponent(city)}&window=30d`)
    setItems(data.items)
  }
  useEffect(()=>{ load() },[])

  return (
    <main className="container py-8 space-y-4">
      <h1 className="text-2xl font-bold">Employer Dashboard</h1>
      <div className="card flex gap-3">
        <select className="input w-60" value={city} onChange={e=>setCity(e.target.value)}>
          {['Bengaluru','Hyderabad','Pune','Mumbai','NCR','Chennai'].map(c=> <option key={c}>{c}</option>)}
        </select>
        <button className="btn" onClick={load}>Refresh</button>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {items.map((it, i)=> (
          <Card key={i}>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">{it.role}</div>
                <div className="text-xs text-zinc-500">Postings: {it.postings_count}</div>
              </div>
              <div className="text-right text-sm">
                {it.salary_p50 ? `Median: ₹${Math.round(it.salary_p50/100000)/10} LPA` : '—'}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </main>
  )
}
