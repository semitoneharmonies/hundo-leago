import {useRef,useState} from 'react'
import {ArrowDown,ArrowUp,ChartNoAxesColumn,ChevronDown} from 'lucide-react'
import {Flag} from './Flag'
import './skaterLeaders.css'

function Filter({label,value,onChange,children}){
  return <div className="ht-leader-filter">
    <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{children}</select>
    <ChevronDown size={14} aria-hidden="true"/>
  </div>
}

function gamesPlayed(row){
  if(row.gp==null||row.gpIncomplete&&!row.gp)return '—'
  return row.gpIncomplete?row.gp+'+':row.gp
}

export function SkaterLeaders({room,countries}){
  const [position,setPosition]=useState('')
  const [country,setCountry]=useState('')
  const [team,setTeam]=useState('')
  const [{sort,ascending},setSort]=useState({sort:'P',ascending:false})
  const scroll=useRef(null)
  const Arrow=ascending?ArrowUp:ArrowDown
  const byPlayer=new Map(room.form.map(p=>[p.id,p]))
  const contracts=new Map(room.members.flatMap(m=>m.roster.map(s=>[s.playerId,{owner:m,price:s.price}])))
  const rows=[]
  for(const p of room.players){
    if(position&&position!==p.position||country&&country!==p.team)continue
    const {owner,price}=contracts.get(p.id)??{}
    if(team&&(team==='free'?owner:String(owner?.id)!==team))continue
    const form=byPlayer.get(p.id)
    if(!form)continue
    rows.push({...p,...form,owner,Salary:price,GP:form.gpIncomplete&&!form.gp?null:form.gp,
      G:form.goals,A:form.assists,P:form.goals+form.assists,FP:form.points})
  }
  rows.sort((a,b)=>{
    const x=a[sort],y=b[sort]
    if((x==null)!==(y==null))return x==null?1:-1
    return (x==null?0:ascending?x-y:y-x)||b.P-a.P||b.FP-a.FP||a.name.localeCompare(b.name,'en')
  })
  const sortHeader=(key,label)=><th scope="col" className={'ht-stat-'+key} aria-sort={sort===key?(ascending?'ascending':'descending'):'none'}>
    <button type="button" title={label} aria-label={'Rank by '+label} onClick={()=>{
      setSort({sort:key,ascending:sort===key&&!ascending})
      scroll.current.scrollTop=0
    }}>
      {key}{sort===key&&<Arrow size={11} aria-hidden="true"/>}
    </button>
  </th>
  return <section className="card ht-leaders" aria-label="Top 50 Skaters">
    <header className="line">
      <h2><ChartNoAxesColumn aria-hidden="true"/>Top 50 Skaters</h2>
      {room.provisional>0&&<span className="ht-leader-live">Live</span>}
    </header>
    <div className="ht-leader-filters">
      <Filter label="Position" value={position} onChange={setPosition}>
        <option value="">All positions</option><option value="F">Forwards</option><option value="D">Defence</option>
      </Filter>
      <Filter label="Country" value={country} onChange={setCountry}>
        <option value="">All countries</option>
        {Object.entries(countries).sort((a,b)=>a[1].localeCompare(b[1])).map(([code,name])=>
          <option key={code} value={code}>{name}</option>)}
      </Filter>
      <Filter label="HT team" value={team} onChange={setTeam}>
        <option value="">All HT teams</option><option value="free">Unrostered</option>
        {room.members.map(m=><option value={m.id} key={m.id}>{m.name}</option>)}
      </Filter>
    </div>
    <div className="ht-leader-scroll" ref={scroll} key={[position,country,team].join('/')} tabIndex={0}
      role="region" aria-label="Skater rankings">
      <table aria-label="Tournament skaters">
        <colgroup><col/><col className="ht-country-col"/><col className="ht-owner-col"/>
          <col className="ht-salary-col"/><col className="ht-number-col"/><col className="ht-number-col"/><col className="ht-number-col"/>
          <col className="ht-p-col"/><col className="ht-fp-col"/></colgroup>
        <thead><tr>
          <th scope="col">Player</th><th scope="col">Country</th><th scope="col">HT team</th>
          {sortHeader('Salary','salary')}{sortHeader('GP','games played')}{sortHeader('G','goals')}
          {sortHeader('A','assists')}{sortHeader('P','points')}{sortHeader('FP','fantasy points')}
        </tr></thead>
        <tbody>
          {rows.slice(0,50).map((r,index)=>
            <tr key={r.id} data-mine={room.me!=null&&r.owner?.id===room.me}>
              <th scope="row"><div><span>{index+1}</span><bdi>{r.name}
                <small className="ht-compact-owner">{r.owner?.name??'Unrostered'}</small></bdi></div></th>
              <td title={countries[r.team]}><div><Flag team={r.team}/><span>{r.team}</span></div></td>
              <td title={r.owner?.name??'Unrostered'}><bdi>{r.owner?.name??'—'}</bdi></td>
              <td>{r.Salary==null?'—':'$'+r.Salary}</td>
              <td title={r.gpIncomplete?'Some game lineups are unavailable':undefined}>{gamesPlayed(r)}</td>
              <td>{r.goals}</td><td>{r.assists}</td><td>{r.P}</td><td>{r.FP.toFixed(2)}</td>
            </tr>)}
        </tbody>
      </table>
      {!rows.length&&<p role="status">No skaters match these filters.</p>}
    </div>
  </section>
}
