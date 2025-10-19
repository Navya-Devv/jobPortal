export function TrendTile({ title, value, sub }:{title:string,value:string|number,sub?:string}){
  return (
    <div className="card">
      <div className="text-sm text-zinc-400">{title}</div>
      <div className="text-2xl font-semibold">{value}</div>
      {sub && <div className="text-xs text-zinc-500">{sub}</div>}
    </div>
  )
}
