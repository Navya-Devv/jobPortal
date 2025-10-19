// web/src/components/Filters.tsx
export function Filters(props: {
  skills: string; setSkills: (v:string)=>void;
  city: string; setCity:(v:string)=>void;
  workedAs?: string; setWorkedAs?:(v:string)=>void;
  exp?: string; setExp?:(v:string)=>void;
}) {
  const { skills, setSkills, city, setCity } = props
  const workedAs = props.workedAs ?? ''
  const setWorkedAs = props.setWorkedAs ?? (()=>{})
  const exp = props.exp ?? 'any'
  const setExp = props.setExp ?? (()=>{})

  return (
    <div className="card grid gap-3 md:grid-cols-4">
      <input className="input md:col-span-2" placeholder="Skills (comma) e.g., react,nextjs"
        value={skills} onChange={e=>setSkills(e.target.value)} />
      <input className="input" placeholder="Worked as (e.g., Frontend Engineer)"
        value={workedAs} onChange={e=>setWorkedAs(e.target.value)} />
      <div className="flex gap-3">
        <select className="input" value={city} onChange={e=>setCity(e.target.value)}>
          {['Bengaluru','Hyderabad','Pune','Mumbai','NCR','Chennai'].map(c=> <option key={c}>{c}</option>)}
        </select>
        <select className="input" value={exp} onChange={e=>setExp(e.target.value)}>
          {['any','fresher','0-2','1-3','2-5','5-8','8+'].map(x => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
    </div>
  )
}
