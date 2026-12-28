import {useEffect,useId,useRef,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {ArrowUpRight,Check,ChevronDown,ChevronLeft,Shirt} from 'lucide-react'
import {Flag} from './Flag'
import {lineups} from './lineups.mjs'
import './rosters.css'

// Preserve the room invitation when switching teams or returning to the lobby.
function destination(search,team){
  const params=new URLSearchParams(search)
  if(team)params.set('roster',team)
  else params.delete('roster')
  return {search:params.toString()}
}

export function RosterMenu({countries,team,onSelect}){
  const {search}=useLocation()
  const [open,setOpen]=useState(false)
  const [above,setAbove]=useState(false)
  const root=useRef(null)
  const trigger=useRef(null)
  const id=useId()
  function toggle(){
    const {top,bottom}=trigger.current.getBoundingClientRect()
    const roomBelow=window.innerHeight-bottom
    setAbove(roomBelow<270&&top-74>roomBelow)
    setOpen(!open)
  }
  useEffect(()=>{
    if(!open)return
    const dismiss=e=>{if(!root.current?.contains(e.target))setOpen(false)}
    const escape=e=>{
      if(e.key==='Escape'){
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('keydown',escape)
    }
  },[open])
  return <div className="rosterMenu" ref={root}
    onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <button className="rosterTrigger" type="button" ref={trigger} aria-expanded={open}
      aria-controls={open?id:undefined} onClick={toggle}>
      <Shirt aria-hidden="true"/>Rosters<ChevronDown aria-hidden="true"/>
    </button>
    {open&&<nav className={above?"rosterChoices above":"rosterChoices"} id={id} aria-label="Team rosters">
      {Object.keys(lineups).map(code=><Link key={code} to={destination(search,code)} replace={!!team}
        aria-current={team===code?'page':undefined} onClick={()=>{onSelect?.();setOpen(false)}}>
        <Flag team={code}/>{countries[code]}
        {team===code&&<Check size={14} aria-hidden="true"/>}
      </Link>)}
    </nav>}
  </div>
}

function Skater({name}){
  if(!name)return <span className="linePending">Unlisted</span>
  const lastSpace=name.lastIndexOf(' ')
  return <><span>{name.slice(0,lastSpace)}</span>{' '}<strong>{name.slice(lastSpace+1)}</strong></>
}

function Lines({title,positions,rows}){
  const id=useId()
  return <section className="card lineGroup">
    <h2 id={id}>{title}</h2>
    <table aria-labelledby={id}>
      <thead><tr><th scope="col" aria-label={positions.length===3?'Line':'Pair'}>#</th>
        {positions.map(position=><th scope="col" key={position}>{position}</th>)}
      </tr></thead>
      <tbody>{rows.map((row,index)=><tr key={index}>
        <th scope="row"><span>{index+1}</span></th>
        {row.map((name,i)=><td key={positions[i]}><Skater name={name}/></td>)}
      </tr>)}</tbody>
    </table>
  </section>
}

export function RosterPage({team,countries,combined=false}){
  const {search}=useLocation()
  const heading=useRef(null)
  const {source,url,rosterUrl,updated,projected,forwards,defence}=lineups[team]
  const country=countries[team]
  useEffect(()=>{
    document.scrollingElement?.scrollTo?.(0,0)
    heading.current.focus({preventScroll:true})
  },[country])
  return <main className="linePage">
    <div className="lineToolbar">
      <Link to={destination(search)} replace><ChevronLeft size={17}/>{combined?'World Juniors':'Lobby'}</Link>
      <RosterMenu countries={countries} team={team}/>
    </div>
    <div className="lineBanner">
      <Flag team={team}/>
      <div>
        <div className="kicker">World Juniors 2027</div>
        <h1 ref={heading} tabIndex={-1}>{country}</h1>
      </div>
    </div>
    <div className="lineSource">
      <span>{projected?'Projected lines':'Lines'} · <time dateTime={updated}>{new Date(updated).toLocaleDateString('en-CA',{month:'short',day:'numeric',timeZone:'UTC'})}</time></span>
      <a href={url} target="_blank" rel="noopener noreferrer">{source}<ArrowUpRight aria-hidden="true"/></a>
      {rosterUrl&&<a href={rosterUrl} target="_blank" rel="noopener noreferrer">Camp roster<ArrowUpRight aria-hidden="true"/></a>}
    </div>
    <div className="lineTables">
      <Lines title="Forwards" positions={['LW','C','RW']} rows={forwards}/>
      <Lines title="Defence" positions={['LD','RD']} rows={defence}/>
    </div>
  </main>
}
