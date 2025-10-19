import { useState } from 'react'
import { useRouter } from 'next/router'

export default function Skills() {
  const [skills, setSkills] = useState<string>('react,nextjs,typescript')
  const [city, setCity] = useState('Bengaluru')
  const r = useRouter()

  return (
    <main className="container py-10 space-y-4">
      <h1 className="text-2xl font-bold">Tell us your skills</h1>
      <textarea className="input h-40"
        placeholder="Comma-separated, e.g., python, django, postgresql"
        value={skills} onChange={e=>setSkills(e.target.value)} />
      <div className="flex gap-3">
        <select className="input w-60" value={city} onChange={e=>setCity(e.target.value)}>
          {['Bengaluru','Hyderabad','Pune','Mumbai','NCR','Chennai'].map(c=> <option key={c}>{c}</option>)}
        </select>
        <button className="btn" onClick={()=> r.push(`/results?city=${encodeURIComponent(city)}&skills=${encodeURIComponent(skills)}`)}>Find jobs</button>
      </div>
    </main>
  )
}
