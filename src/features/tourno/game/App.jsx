import {useState,useEffect,useRef,useId} from 'react'
import {ArrowRight, CalendarDays, X, Clock3, ChevronDown} from 'lucide-react'
import {GameScore,LiveLabel} from '../../../components/GameLabels.jsx'
import {ManagerIdentity} from './ManagerIdentity'
import {Flag} from './Flag'
import {Arena} from './Arena'
import {Rooms} from './Rooms'
import {RosterMenu} from './Rosters'
import {TournoGuide} from './TournoGuide'
import {RoomFacts} from './Commissioner'
import {defaultRules,defaultTitle,bidEditLimit,rosterSize,rosterTiers} from './rules.mjs'
import {auctionWindow,openingTime} from './auctionTime.mjs'
import {TournamentTree} from './TournamentTree'
import './goalLog.css'
import './worldJuniors.css'

const dayLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const tv=time=>{const [h,m]=time.split(':');return (Number(h)%12||12)+':'+m+(h>=12?' pm':' am')}
export function Modal({title,close,children}){
  const ref=useRef()
  useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[])
  return <dialog ref={ref} aria-label={title} onCancel={close}>
    <div className="line"><h2>{title}</h2><button className="icon" onClick={close} aria-label="Close"><X/></button></div>
    {children}
  </dialog>
}
function GoalLog({result,countries}){
  const {goals,shootoutWinner,homeScore,awayScore}=result
  if(!homeScore&&!awayScore)return <p className="goalNotice">No goals yet.</p>
  if(!goals)return <p className="goalNotice">Goal details are pending.</p>
  return <ol className="goalList" aria-label="Goals in order">
    {goals.map(({team,scorer,assists,period,seconds,homeScore,awayScore},index)=>
      <li key={period+'-'+seconds} data-period-break={index>0&&goals[index-1].period!==period}>
        <span role="img" aria-label={countries[team]}><Flag team={team}/></span>
        <div className="goalPlayers"><b>{scorer}</b>
          <small>{assists.length?<>{assists.length===1?'Assist':'Assists'} · {assists.join(', ')}</>:'Unassisted'}</small>
        </div>
        <span className="goalTime">
          <span>{period<4?'P'+period:period===4?'OT':(period-3)+'OT'}</span>
          {String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}
        </span>
        <strong>{awayScore}–{homeScore}</strong>
      </li>)}
    {shootoutWinner&&<li data-period-break={goals.length>0}>
      <span role="img" aria-label={countries[shootoutWinner]}><Flag team={shootoutWinner}/></span>
      <b>Shootout winner</b><span className="goalTime">SO</span><strong>{awayScore}–{homeScore}</strong>
    </li>}
  </ol>
}

function GameRow({game:g,countries,open,toggle}){
  const id=useId()
  const result=g.result
  const live=result?.status==='live'
  const status=live?'Live':'Final'
  const row=<>
    <span className="stage">{g.stage}<small>{tv(g.time)}</small></span>
    <span className="country" title="Away"><b>{countries[g.away]||'TBD'}</b><em>{g.away||'TBD'}</em><Flag team={g.away}/></span>
    <GameScore result={result}/>
    <span className="country" title="Home"><Flag team={g.home}/><b>{countries[g.home]||'TBD'}</b><em>{g.home||'TBD'}</em></span>
    <span className="matchStatus">
      <span className="matchBadge">{live?<LiveLabel/>:result?status:g.id}</span>
      {result&&<ChevronDown size={16} aria-hidden="true"/>}
    </span>
  </>
  if(!result)return <div className="match">{row}</div>
  return <>
    <button className="match" type="button" aria-expanded={open} aria-controls={id} onClick={toggle}
      aria-label={g.stage+' · '+tv(g.time)+' · '+countries[g.away]+' '+result.awayScore+' at '+countries[g.home]+' '+result.homeScore+' · '+status+' · Goals'}>
      {row}
    </button>
    <div id={id} hidden={!open}>{open&&<GoalLog result={result} countries={countries}/>}</div>
  </>
}

export function Schedule({games,countries,initial}){
  const days=[...new Set(games.map(g=>g.date))]
  const [date,choose]=useState(initial||games.filter(g=>g.result).at(-1)?.date||days[0])
  const [expanded,expand]=useState(null)
  const list=games.filter(g=>g.date===date)
  return <section className="card schedule">
    <div className="line scheduleHeading"><h2><CalendarDays/> Schedule</h2><small>Vancouver time</small><TournamentTree games={games}/></div>
    <div className="dates">{days.map(d=><button key={d} aria-pressed={date===d} onClick={()=>{choose(d);expand(null)}}>
      <span>{dayLabel(d).split(',')[0]}</span>{d.slice(5,7)==='12'?'Dec':'Jan'} {Number(d.slice(8))}
    </button>)}</div>
    {list.map(g=><GameRow key={g.id} game={g} countries={countries} open={expanded===g.id}
      toggle={()=>expand(expanded===g.id?null:g.id)}/>)}
  </section>
}
export function Rules({close,room}){
  const r=room?.rules||defaultRules('tourno','local')
  return <Modal title={room?'Room rules':'Tournament rules'} close={close}>
    <div className="rulesHeading"><b>{room?.title||defaultTitle}</b>
      {room&&<small>Commissioner · {room.commissioner}</small>}
    </div>
    <RoomFacts rules={r} practice={room?.practice} managerCount={room?.members.length} preview={!room||room.phase==='waiting'}/>
    <ol className="rules">
      <li><b>Build your roster</b><p>{r.flex?'Either a forward or a defenceman can fill a flex spot. ':''}Your ${r.budget} cap covers the whole tournament. Reserve ${r.minBid} per unfilled spot in the opening auction. Sign at least one skater to compete.</p></li>
      {r.flex?<><li><b>Sealed bids</b><p>The first bid starts a three-hour timer. Bidding and timers pause at midnight and resume Dec 23 at 10 am Vancouver time. New skaters need three hours of bidding time left. Open bids reserve cap space. Losing bids release it.</p></li>
        <li><b>{bidEditLimit} edits for the tournament</b><p>Each raise costs one edit. You can’t lower or cancel a bid. Use all your edits on one skater or save them for later rounds. The highest bid when the timer ends wins. Ties go to whoever offered that amount first. Signed contracts are final. No trades or buyouts.</p></li></>:
        <li><b>Sealed bids</b><p>This room uses the original rules. Bids are final. The highest bid wins. Earlier bids win ties. Player timers stop at the auction deadline.</p></li>}
      {r.bankRounds.length>0&&<li><b>Replacement auctions</b><p>Bid with your remaining cap space to fill open spots between rounds. You can spend it all on one skater. New signings score from the next round.</p></li>}
      <li><b>Eliminations</b><p>Only the eight quarterfinal teams advance after the group stage. The relegation game earns no points. All four semifinal teams play for medals. You keep eliminated skaters’ points and their roster spots reopen. Their salaries still count against the cap. Unused cap space earns no points. Equal totals share a rank.</p></li>
      <li><b>Count the points</b><p>Add the defence bonus to each goal or assist by a defenceman. Apply only the multiplier for that game, rounding each credit to two decimals. Group games use base scoring.</p></li>
      <li><b>Shared rooms</b><p>{room&&room.phase!=='waiting'
        ?'Registration is closed. The standings, rosters and games are public. Chat is for room managers.'
        :'Join an open room before the auction starts. Invite links and room codes also work.'} At least two managers must sign a skater for the result to count.</p></li>
    </ol>
    <button className="primary wide" onClick={close}>Got it</button>
  </Modal>
}
export function WorldJuniorsBanner({countries,spectator,children}){
  return <section className="ht-world" aria-label="World Juniors">
    <div className="ht-world-art"><Arena/></div>
    <div className="ht-world-copy">
      <div className="kicker"><span className="dash"/>Edmonton &amp; Red Deer</div>
      <h1>World <i>Juniors</i></h1>
      <div className="period">Dec 26, 2026 <span>–</span> Jan 5, 2027</div>
    </div>
    <div className="ht-world-actions">
      {spectator?<span className="ht-viewer">Spectating · Read only</span>:children}
      <RosterMenu countries={countries}/>
    </div>
  </section>
}

export function Lobby({event,send,busy,resume,name,account,draft,onViewRoster,recent=[],invitation='',invalidInvite=false}){
  const modes={local:'Shared room',join:'Use code'}
  const [mode,setMode]=useState(draft?.mode??(invitation||invalidInvite?'join':'local'))
  const [title,setTitle]=useState(draft?.title??'')
  const [code,setCode]=useState(draft?.code??invitation)
  const shared=recent.filter(item=>item.mode!=='practice')
  const target=mode==='join'&&shared.find(item=>item.code===code.trim().toUpperCase())
  const r=defaultRules('tourno',mode)
  const sizeRange=rosterSize(rosterTiers.at(-1))+'–'+rosterSize(rosterTiers[0])+' skaters'
  const identity=<div className="signedManager">
    <small>Playing as</small><ManagerIdentity name={name} appearance={account.appearance}/>
  </div>
  const opensAt=openingTime
  const [closedAt,setClosedAt]=useState(null)
  useEffect(()=>{
    const delay=opensAt-event.now
    if(delay<=0||delay>2147483647)return
    const timer=setTimeout(()=>setClosedAt(opensAt),delay)
    return ()=>clearTimeout(timer)
  },[event.now,opensAt])
  const closed=event.now>=opensAt||closedAt===opensAt
  const joinedCodes=new Set(recent.map(item=>item.code))
  const open=closed?[]:(event.openRooms??[]).filter(item=>item.mode!=='practice'&&!joinedCodes.has(item.code))
  const unavailable=closed&&!target
  function start(){
    if(busy||unavailable)return
    if(target)return resume(target)
    send(mode==='join'?{action:'join',code:code.trim().toUpperCase()}:
      {action:'create',mode,title:title.trim()})
  }
  const hasRooms=open.length+shared.length>0
  return <main>
    <div className="landing">
      <section className="hero">
        <Arena/>
        <div className="heroCopy">
          <div className="kicker"><span className="dash"/> Edmonton &amp; Red Deer</div>
          <h1>World<br/><i>Juniors</i></h1>
          <div className="period">Dec 26, 2026 <span>–</span> Jan 5, 2027</div>
        </div>
        <div className="heroFoot">
          <div className="heroStats">{(mode==='join'?['10 teams','2 cities','11 days','29 games']:['$'+r.budget+' cap',sizeRange,r.flex+' flex',bidEditLimit+' edits']).map(t=><b key={t}>{t}</b>)}</div>
          {onViewRoster&&<RosterMenu countries={event.countries} onSelect={()=>onViewRoster({mode,title,code})}/>}
        </div>
      </section>
      <Rooms joined={shared} available={open} {...{invitation,busy,resume,send,closed}}/>
      <form className="card setup" onSubmit={e=>{e.preventDefault();start()}}>
        <div className="line"><h2>{mode==='join'&&invitation?'Room invite':'Play Tourno'}</h2><TournoGuide/></div>
        <div className="switch">{Object.keys(modes).map(k=>
          <button type="button" key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{modes[k]}</button>)}</div>
        {identity}
        {mode==='join'?<>
          <label>Room code<input placeholder="8-character code" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={8} pattern="[A-F0-9]{8}" title="8 letters A–F or digits 0–9" required/></label>
          {invalidInvite&&!code&&<small role="alert">Invalid invite link. Enter the room code or ask for a new link.</small>}
        </>:
        <>
          <label className="roomTitleField">Tournament name
            <input value={title} onChange={e=>setTitle(e.target.value)} placeholder={defaultTitle} maxLength={40} autoComplete="off"/>
          </label>
          <div className="auctionSummary"><Clock3 size={16}/>Auction<span>{auctionWindow()}</span></div>
        </>}
        <button className={hasRooms&&mode!=='join'?'primary wide alternate':'primary wide'} disabled={busy||unavailable}>{target?'Open room':mode==='join'?'Join room':'Create room'}<ArrowRight size={18}/></button>
        {unavailable?<small className="explain" role="status">Entry closed.{mode!=='join'&&' · Vancouver time'}</small>:
          mode!=='join'&&<small className="explain">Vancouver time · Open to all</small>}
      </form>
    </div>
    <Schedule games={event.schedule} countries={event.countries}/>
    {event.feed==='needs review'&&<div className="foot" role="status">Score updates are delayed.</div>}
  </main>
}
