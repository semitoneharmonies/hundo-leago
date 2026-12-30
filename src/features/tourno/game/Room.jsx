import {Fragment,useEffect,useId,useMemo,useRef,useState} from 'react'
import {Trophy,Timer,Pause,ChevronDown,Search,Shield,LockKeyhole,Pencil} from 'lucide-react'
import {auctionPaused,biddingTimeLeft,bidEditLimit,rosterSize,usesAuctionCalendar,vacancies} from './rules.mjs'
import {auctionWindow,duration,vancouverTime} from './auctionTime.mjs'
import {BankJersey,BankPanel} from './Bank'
import {ManagerIdentity} from './ManagerIdentity'
import {TournoAudio} from './TournoAudio'
import {DailyUserStripes} from '../../daily/DailyUserStripes.jsx'
import '../../daily/DailyAuctionBoard.css'
import './auction.css'
import {Flag} from './Flag'
import {SkaterLeaders} from './SkaterLeaders'
import {RoomInvite} from './RoomInvite'
import {Modal,Schedule} from './App'
import {GameScore,LiveLabel} from '../../../components/GameLabels.jsx'

function clock(room,until,now){
  const n=Math.ceil(biddingTimeLeft(room,until,now)/1000)
  const pad=value=>String(value).padStart(2,'0')
  return (n>=3600?Math.floor(n/3600)+':':'')+pad(Math.floor(n/60)%60)+':'+pad(n%60)
}
const money=n=>'$'+n
const campNotice='Camp rosters · Final cuts pending'
function Player({p}){
  return <div className="player"><Flag team={p.team}/><div>{p.name}<small>{p.team} · {p.position==='F'?'Forward':'Defence'}</small></div></div>
}
function Bid({p,minBid,max,close,submit,busy,round,form,prior,editsLeft,unavailable,bidError}){
  const [value,setValue]=useState(String(minBid))
  const editing=prior!=null
  const disabled=busy||unavailable||!Number.isSafeInteger(Number(value))||Number(value)<minBid||Number(value)>max
  const amounts=[...new Set([minBid,5,10,20])].filter(n=>n>=minBid && n<max)
  return <Modal title={editing?'Raise sealed bid':'Sealed bid'} close={close}>
    <div className="focus"><Player p={p}/><span>Max {money(max)}</span></div>
    {round&&<p>{form.goals} G · {form.assists} A · {form.points.toFixed(2)} points so far</p>}
    <form onSubmit={async e=>{
      e.preventDefault()
      if(disabled)return
      if(await submit({action:'bid',after:round?.after,playerId:p.id,amount:Number(value)}))close()
    }}>
      <label>{editing?'Raise to':'Your bid'} ($) · {money(minBid)} minimum<input type="number" inputMode="numeric" min={minBid} max={max} step="1" required value={value} onChange={e=>setValue(e.target.value)} onFocus={e=>e.target.select()}/></label>
      <div className="quick">{amounts.map(n=><button key={n} type="button" onClick={()=>setValue(String(n))}>{money(n)}</button>)}<button type="button" disabled={max<minBid} onClick={()=>setValue(String(max))}>Max</button></div>
      {bidError&&<p className="ht-bid-error" role="alert">{bidError}</p>}
      <p role="status">{unavailable||(editing?
        <>Current bid <b>{money(prior)}</b> · Uses 1 of {editsLeft} edits left. Ties go to whoever offered that amount first.</>:
        editsLeft==null?'Bids in this room are final.':editsLeft?'Your first bid uses no edits. You can only raise it.':'You have no edits left. This bid is final.')}</p>
      <button className="primary wide" disabled={Boolean(disabled)}>{editing?'Confirm edit':'Confirm bid'} · {money(value)}</button>
    </form>
  </Modal>
}
// Use the team's colours for the same position swatches and lot ribbons as Daily.
const colours={
  CAN:['#ce2034','#fff','#191d24'],CZE:['#184384','#dc2b38','#fff'],
  FIN:['#0a4485','#f4f7ff','#497bac'],GER:['#282933','#db2130','#ffc92f'],
  LAT:['#8e243d','#fff','#5e1229'],NOR:['#e41f3c','#002c69','#fff'],
  SUI:['#ed2335','#fff','#b41426'],SVK:['#184d9a','#fff','#da2f47'],
  SWE:['#135da1','#ffca1a','#1861a5'],USA:['#183a71','#cc3347','#fff']
}
function teamStyle(team){
  const [primary,accent,stripe]=colours[team]??['#31485d','#b4f241','#172333']
  return {'--team-primary':primary,'--team-accent':accent,'--team-stripe':stripe}
}
const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
const panels=['Player pool','Auction floor','Roster']
const nameOrder=new Intl.Collator('en-CA',{sensitivity:'base',ignorePunctuation:true})
// The World Juniors snapshot has display names only. Keep its multi-word
// surnames together while allowing multiple given names and hyphenated names.
const compoundSurnames=new Map([
  ['Mateu Späth Mariscal','Späth Mariscal'],
  ['Guus van der Kaaij','van der Kaaij'],
  ['Dennis van Gessel','van Gessel']
])
function surname(player){
  return player.lastName||compoundSurnames.get(player.name)||player.name.slice(player.name.lastIndexOf(' ')+1)
}
function bySurname(a,b){
  return nameOrder.compare(surname(a),surname(b))||nameOrder.compare(a.name,b.name)
}

function RosterPanel({room:r,manager,select,current,pool,size,round}){
  const {forwards,defence,budget}=r.rules
  const mine=manager.id===r.me
  const cap=mine?r.mine.available:budget-manager.spent
  // Only signed, surviving players are visible when changing managers.
  const slots=Array.from({length:size},(_,i)=>({
    position:i<forwards?'F':i<forwards+defence?'D':'Flex',
    number:i<forwards?i+1:i<forwards+defence?i+1-forwards:i+1-forwards-defence
  }))
  for(const signing of current){
    const player=pool.get(signing.playerId)
    const slot=slots.find(s=>!s.player&&s.position===player.position)??slots.find(s=>!s.player&&s.position==='Flex')
    if(slot)Object.assign(slot,{player,price:signing.price})
  }
  return <section className="hda-panel hda-roster" id="ht-roster" aria-label="Roster">
    <div className="hda-roster-banner hd-user-stripe-cell">
      <DailyUserStripes appearance={manager.dailyAppearance}/>
      <header className="hda-panel-head"><h2>Roster</h2><strong className="hda-live-count">{current.length}/{size}</strong></header>
      <div className="hda-roster-controls">
        <div className="hda-manager-switch">
          <select aria-label="Manager" value={manager.id} onChange={e=>select(e.target.value)}>
            {r.members.map(m=><option value={m.id} key={m.id}>{m.name}{m.id===r.me?' (you)':''}</option>)}
          </select>
          <ChevronDown className="hda-manager-chevron" size={18}/>
        </div>
      </div>
      <div className="ht-cap">{round&&!manager.roster.length?<small>Spectating</small>:<>
        <BankJersey amount={cap} appearance={manager.dailyAppearance}/>
        <small>{mine?'Cap space':'After signings'}</small>
      </>}</div>
    </div>
    <div className="hda-roster-list">
      <table className="hda-slots" aria-label={manager.name+' roster'}>
        <tbody>{slots.map(({player,price,position,number})=><tr key={position+number}>
          <th scope="row">{position}{number}</th>
          <td>{player?<><Flag team={player.team}/>{player.name}</>:<span className="ht-open">Open</span>}</td>
          <td>{player&&money(price)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}
function Auction({room:r,now,paused,event,busy,send,bidError,clearBidError}){
  const [managerId,setManagerId]=useState(r.me)
  const [tab,setTab]=useState(0),[onlyMine,setOnlyMine]=useState(false)
  const board=useRef(null)
  function showPanel(index){
    const el=board.current
    el.scrollTo({left:el.children[index].offsetLeft-el.children[0].offsetLeft,behavior:'instant'})
    setTab(index)
  }
  const [pick,choose]=useState(null), [search,type]=useState(''), [pos,setPos]=useState(''), [nation,setNation]=useState('')
  const me=r.members.find(m=>m.id===r.me)
  const round=r.bank.current
  const {minBid,budget,forwards,defence,flex,openingMinutes,lotSeconds,bankLotSeconds}=r.rules
  const size=rosterSize(r.rules)
  const playerSeconds=round?bankLotSeconds:lotSeconds
  const resumeAt=r.resumesAt&&vancouverTime(r.resumesAt)+' Vancouver time'
  const period=resumeAt?(now<r.pauseAt?'Pauses at midnight · Resumes '+resumeAt:'Ends at midnight Vancouver time'):
    usesAuctionCalendar(r)?auctionWindow(round?.after,r.endsAt)+' Vancouver time':duration((round?r.bank.minutes:openingMinutes)*60)
  const nominationsClosed=flex&&biddingTimeLeft(r,r.endsAt,now)<playerSeconds*1000
  const form=new Map(r.form.map(p=>[p.id,p]))
  const eligible=new Set(r.bank.eligible)
  const pool=new Map(r.players.map(p=>[p.id,p]))
  const active=m=>m.roster.filter(s=>!r.done.includes(pool.get(s.playerId).team))
  const signed=new Set(r.members.flatMap(m=>m.roster.map(p=>p.playerId)))
  const open=new Map(r.lots.map(l=>[l.playerId,l]))
  const query=normalize(search)
  const manager=r.members.find(m=>String(m.id)===String(managerId))??me
  const alphabetical=useMemo(()=>[...r.players].sort(bySurname),[r.players])
  const choices=alphabetical.filter(p=>!signed.has(p.id) && !open.has(p.id) && (!round||eligible.has(p.id)) && (!pos||p.position===pos) && (!nation||p.team===nation) &&
    (!query||normalize(p.name+' '+p.team+' '+event.countries[p.team]).includes(query)))
  const limit=p=>open.get(p.id)?.maxEdit??r.mine['max'+p.position]
  const lots=r.lots.filter(l=>l.ownBid!==null)
  const currentRoster=active(me)
  const reserved=[...currentRoster,...lots]
  const myF=reserved.filter(row=>pool.get(row.playerId).position==='F').length
  const {openF,openD,openFlex}=vacancies(r.rules,myF,reserved.length-myF)
  const floor=[...(onlyMine?lots:r.lots)].sort((a,b)=>a.endsAt-b.endsAt)
  const stats=p=>{
    const line=form.get(p.id)
    return line.goals+' G · '+line.assists+' A · '+line.points.toFixed(2)+' FP'
  }
  const select=p=>{
    if(bidError)clearBidError?.()
    choose({p,prior:open.get(p.id)?.ownBid??null})
  }
  function bidButton(p,lot){
    const closed=paused||now>=(lot?.endsAt??r.endsAt)||(!lot&&nominationsClosed)
    const allowed=limit(p)>=minBid
    return <button className="hda-bid bid" aria-label={'Bid on '+p.name} disabled={busy||closed||!allowed}
      onClick={()=>select(p)}>{closed?'—':allowed?'Bid':r.mine.available<minBid?money(r.mine.available):round&&!me.roster.length?'—':'Full'}</button>
  }
  const minimum=prior=>prior==null?minBid:Math.max(minBid,prior+1)
  const selected=pick&&open.get(pick.p.id)
  const unavailable=pick&&(
    paused?'Bidding paused until '+resumeAt+'.':
    signed.has(pick.p.id)||now>=(selected?.endsAt??r.endsAt)?'Bidding has closed.':
    !selected&&nominationsClosed?'New nominations are closed.':
    (selected?.ownBid??null)!==pick.prior?'Your bid changed. Reopen it to continue.':
    pick.prior!=null&&!r.mine.editsLeft?'You have no edits left.':
    pick.prior!=null&&selected.maxEdit<minimum(pick.prior)?'No cap space to raise this bid.':'')
  const canEdit=lot=>!paused&&r.mine.editsLeft>0&&lot.maxEdit>=minimum(lot.ownBid)&&now<lot.endsAt
  return <>
    <div className="auctionTitle">
      {paused?<div className="kicker" role="status">Auction paused · Bidding and timers resume {resumeAt}</div>:
        <div className="kicker">{round?'Replacement auction':'Opening auction'} · {period} · {duration(playerSeconds)} per skater · {money(minBid)} minimum</div>}
      {round&&<><h2>{round.name} auction</h2><p>New signings score from the next round.</p></>}
    </div>
    <div className={'card wallet'+(round?' bankWallet':'')+(flex?' flexWallet':'')}>
      <div className="walletBank"><small>Cap space</small><b>{money(r.mine.available)}</b></div>
      <div><small>In bids</small><b>{money(r.mine.reserved)}</b></div>
      <div><small>Spent<span className="spentOf"> of {money(budget)}</span></small><b>{money(me.spent)}</b></div>
      {flex>0&&<div className="editsLeft" aria-live="polite"><small>Bid edits left</small><b>{r.mine.editsLeft}/{bidEditLimit}</b></div>}
      <div><small>Forwards</small><b>{forwards-openF}/{forwards}</b></div><div><small>Defence</small><b>{defence-openD}/{defence}</b></div>
      {flex>0&&<div><small>Flex</small><b>{flex-openFlex}/{flex}</b></div>}
    </div>
    {round&&(!r.mine.maxF&&!r.mine.maxD)&&<p className="noFunds">{!me.roster.length?'Only managers with an opening signing can bid.':r.mine.reserved?'Open bids reserve your cap space or roster spots.':!r.mine.available?'You have no cap space left.':r.mine.available<minBid?'Your cap space is below the '+money(minBid)+' minimum bid.':'Your active roster is full.'}</p>}
    <div className="auction hda-auction">
      <div className="hda-panel-nav" role="tablist" aria-label="Auction panels">
        {panels.map((label,i)=><button key={label} role="tab" aria-selected={tab===i} aria-controls={['ht-pool','ht-floor','ht-roster'][i]}
          tabIndex={tab===i?0:-1} onClick={()=>showPanel(i)} onKeyDown={e=>{
            if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
            e.preventDefault()
            const next=(i+(e.key==='ArrowRight'?1:2))%3
            showPanel(next)
            e.currentTarget.parentElement.children[next].focus()
          }}>{label}</button>)}
      </div>
      <div className="hda-board" ref={board} onScroll={e=>{
        const el=e.currentTarget
        const step=el.children[1].offsetLeft-el.children[0].offsetLeft
        if(step>0&&el.scrollWidth>el.clientWidth)setTab(Math.round(el.scrollLeft/step))
      }}>
        <section className="hda-panel hda-pool" id="ht-pool" aria-label="Player pool">
          <header className="hda-panel-head"><h2>Player pool</h2><strong className="hda-live-count">{choices.length}</strong>
            <span className="hda-minimum">{money(minBid)} min</span>
          </header>
          <div className="hda-filters">
            <label className="hda-search"><Search size={16}/><input type="search" aria-label="Search players" placeholder="Find a player" value={search} onChange={e=>type(e.target.value)}/></label>
            <div className="hda-filter-line">
              <div className="hda-position-filter" role="group" aria-label="Position">
                {['','F','D'].map(p=><button key={p} aria-pressed={p===pos} onClick={()=>setPos(p)}>{p||'All'}</button>)}
              </div>
              <select aria-label="Country" value={nation} onChange={e=>setNation(e.target.value)}>
                <option value="">All teams</option>
                {Object.entries(event.countries).map(([k,v])=><option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          {!round&&!nominationsClosed&&<p className="hda-explanation">{campNotice}</p>}
          {nominationsClosed&&<p className="hda-explanation" role="status">Nominations closed. You can still bid on open skaters.</p>}
          <ul className="hda-pool-list">{choices.map(p=><li className="hda-pool-row playerRow" key={p.id}>
            <span className="hda-position-swatch" style={teamStyle(p.team)}><b>{p.position}</b></span>
            <div><strong className="hda-pool-name">{p.name}</strong>{round&&<small className="ht-form">{stats(p)}</small>}</div>
            <small className="ht-team" title={event.countries[p.team]}><Flag team={p.team}/>{p.team}</small>
            {bidButton(p)}
          </li>)}</ul>
          {!choices.length&&<p className="ht-empty">No matching skaters.</p>}
        </section>
        <section className="hda-panel hda-live" id="ht-floor" aria-label="Auction floor">
          <header className="hda-panel-head"><h2>Auction floor</h2><strong className="hda-live-count">{r.lots.length}</strong>
            <button className="hda-your-bids" aria-pressed={onlyMine} onClick={()=>setOnlyMine(!onlyMine)}>Your bids · {lots.length}</button>
          </header>
          {!floor.length?<div className="ht-empty">
            {onlyMine?'No active bids of yours.':paused?'No open bids.':nominationsClosed?'No open auctions.':'Bid on a skater to start an auction.'}
          </div>:<ul className="hda-lots">{floor.map(lot=>{
            const p=pool.get(lot.playerId)
            return <li className="hda-lot floorRow" key={p.id} style={teamStyle(p.team)} data-mine={lot.ownBid!=null}>
              <div className="hda-lot-face">
                <span className="hda-team-stripe" aria-hidden="true"/>
                <time className="hda-lot-clock" dateTime={new Date(lot.endsAt).toISOString()}>{clock(r,lot.endsAt,now)}</time>
                <strong className="hda-lot-name">{p.name}</strong>
                <span className="hda-lot-matchup"><Flag team={p.team}/>{p.team} · {p.position==='F'?'Forward':'Defence'}</span>
                {round&&<small className="ht-form">{stats(p)}</small>}
              </div>
              <div className="hda-lot-footer">
                <strong>{lot.bidCount} bid{lot.bidCount===1?'':'s'}</strong>
                {lot.ownBid==null?bidButton(p,lot):canEdit(lot)&&<button className="hda-bid" aria-label={'Edit bid on '+p.name} disabled={busy} onClick={()=>select(p)}><Pencil size={13}/> Edit</button>}
              </div>
              {lot.ownBid!=null&&<span className="hda-own-bid own">Your bid {money(lot.ownBid)}</span>}
            </li>
          })}</ul>}
        </section>
        <RosterPanel room={r} manager={manager} select={setManagerId} current={active(manager)} pool={pool} size={size} round={round}/>
      </div>
    </div>
    {pick&&<Bid {...pick} round={round} form={form.get(pick.p.id)} minBid={minimum(pick.prior)} max={limit(pick.p)}
      editsLeft={r.mine.editsLeft} unavailable={unavailable} bidError={bidError}
      close={()=>{if(!busy){choose(null);if(bidError)clearBidError?.()}}} busy={busy} submit={send}/>}
  </>
}
function StandingRoster({manager,rounds}){
  return <>
    <div className="statRow labels">
      <span>Skater <span className="rosterSpent">· {money(manager.spent)} spent</span></span>
      <span>Cost</span><span>G</span><span>A</span><span>Pts</span>
    </div>
    {[true,false].map(active=>{
      const group=manager.roster.filter(p=>p.remaining===active).sort((a,b)=>b.after-a.after||b.points-a.points)
      return group.length?<div key={String(active)}>
        {!active&&<div className="finishedLabel">Finished · Points retained</div>}
        {group.map(p=><div key={p.id} className={'statRow'+(!active?' finished':'')}>
          <div><Player p={p}/>{p.after>0&&<small className="signedRound">Signed · {rounds.find(w=>w.after===p.after)?.name}</small>}</div>
          <span>{money(p.price)}</span><span>{p.goals}</span><span>{p.assists}</span><b>{p.points.toFixed(2)}</b>
        </div>)}
      </div>:null
    })}
  </>
}

function Board({room:r,event}){
  const [expanded,setExpanded]=useState([])
  const rosterPrefix=useId()
  const [tab,select]=useState('standings')
  const [compact,setCompact]=useState(()=>window.matchMedia?.('(max-width:1060px)').matches??false)
  useEffect(()=>{
    const query=window.matchMedia?.('(max-width:1060px)')
    if(!query)return
    const resize=()=>{setCompact(query.matches);if(!query.matches)select(t=>t==='top 50'?'standings':t)}
    query.addEventListener('change',resize)
    return ()=>query.removeEventListener('change',resize)
  },[])
  const leaders=<SkaterLeaders room={r} countries={event.countries}/>
  const {goal,assist,defenceBonus,playoffMultiplier,medalMultiplier}=r.rules
  const latest=r.games.filter(g=>g.result).at(-1)
  const latestLive=latest?.result.status==='live'
  return <>
    <div className="boardGrid ht-results">
    {!compact&&leaders}
    <BankPanel room={r}/>
    <div className="standingsArea">
    <section className="card controls">
      <div className="line">
        <div><div className="kicker">{r.complete?'Tournament complete':r.finals+' of '+r.games.length+' final'}
          {!r.complete&&r.provisional>0&&!latestLive&&<LiveLabel>Live points</LiveLabel>}</div>
          <h2>{r.complete?r.ranked.filter(m=>m.rank===1).map(m=>m.name).join(' & ')+' · '+r.ranked[0].points.toFixed(2)+' pts':
            latest?<>{latest.away} <GameScore result={latest.result}/> {latest.home} · {latestLive?<LiveLabel/>:'Final'}</>:'Rosters locked'}</h2></div>
        {r.complete&&<Trophy size={34} className="accent"/>}
      </div>
      <progress max={r.games.length} value={r.finals} aria-label="Final games"/>
      {r.updatedAt&&<small>Last update · {new Date(r.updatedAt-7*3600000).toISOString().slice(0,16).replace('T',' ')} Vancouver</small>}
    </section>
    <div className="tabs">{(compact?['standings','games','top 50']:['standings','games']).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>select(t)}>{t}</button>)}</div>
    {tab==='top 50'&&compact?leaders:tab==='games'?<Schedule games={r.games} initial={latest?.date} countries={event.countries}/>:<section className="card table">
      <div className="standing labels"><span>#</span><span>Manager</span><span>Active</span><span>Cap space</span><span>Points</span><span/></div>
      {r.ranked.map(m=>{
        const open=expanded.includes(m.id)
        const rosterId=rosterPrefix+'-'+m.id
        return <Fragment key={m.id}>
          <button type="button" className="standing" data-self={m.id===r.me} aria-expanded={open} aria-controls={rosterId}
            onClick={()=>setExpanded(ids=>ids.includes(m.id)?ids.filter(id=>id!==m.id):[...ids,m.id])}>
            <b className={m.rank===1?'accent':''}>{m.rank}</b>
            <b><ManagerIdentity name={m.name} appearance={m.dailyAppearance}>
              {m.id===r.me&&<small>You</small>}{m.bot&&<small>Computer</small>}
            </ManagerIdentity></b>
            <span className="remaining">{m.remaining}/{rosterSize(r.rules)}</span>
            <span className="balance">{money(m.bank)}</span>
            <strong className="points">{m.points.toFixed(2)}</strong><ChevronDown size={16} aria-hidden="true"/>
          </button>
          <div className="standingRoster" id={rosterId} hidden={!open} role="group" aria-label={m.name+' roster'}>
            {open&&<StandingRoster manager={m} rounds={r.bank.rounds}/>}
          </div>
        </Fragment>
      })}
      <small className="note">{goal} per goal · {assist} per assist
        {defenceBonus>0&&' · Defence +'+defenceBonus+' for each goal or assist'}
        {playoffMultiplier!==1&&' · Quarterfinals and semifinals ×'+playoffMultiplier}
        {medalMultiplier!==1&&' · Medal games ×'+medalMultiplier}
      </small>
    </section>}
    </div>
    </div>
  </>
}
export function Room({room:r,event,send,busy,userId,bidError,clearBidError,banner}){
  const [now,setNow]=useState(r.now)
  useEffect(()=>{
    const tick=()=>setNow(r.now+Date.now()-r.received)
    tick()
    if(r.phase!=='auction')return
    const timer=setInterval(tick,400)
    return ()=>clearInterval(timer)
  },[r.received,r.now,r.phase])
  useEffect(()=>{window.scrollTo(0,0)},[r.phase,r.bank.current?.after])
  // Stop interaction at the boundary even between polls. Let the server reopen bidding.
  const paused=r.paused||auctionPaused(r,now)
  const name=r.members.find(m=>m.id===r.me)?.name
  const {managers,budget,minBid,forwards,defence,flex,lotSeconds}=r.rules
  const auction=r.phase==='auction'&&!r.spectator
  return <main className={auction?'htAuction':undefined}>
    {banner||<div className="heading line"><div className="roomIdentity"><div className="kicker">Tourno room{r.phase!=='waiting'&&' · '+r.code}</div><h1>{r.title}</h1></div>
      {r.phase==='auction'?<div className="clock">{paused?<Pause size={22}/>:<Timer size={22}/>}{clock(r,r.endsAt,now)}</div>:<span className="tag"><Shield size={14}/><bdi title={name}>{name}</bdi></span>}
    </div>}
    <div className="ht-room-tools">
      <div className="notice"><LockKeyhole size={14}/>{banner&&r.title!=='World Juniors 2027'?r.title+' · ':''}Commissioner {r.commissioner}</div>
      {banner&&r.phase==='auction'&&<div className="clock">{paused?<Pause size={18}/>:<Timer size={18}/>}{clock(r,r.endsAt,now)}</div>}
      {!r.spectator&&<TournoAudio room={r} userId={userId}/>}
    </div>
    {r.phase==='waiting'&&<section className="card waiting">
      <h2>Waiting room · {r.members.length} {r.members.length===1?'manager':'managers'}</h2>
      <p className="accent">Opening auction · Vancouver time<br/>{auctionWindow()}</p>
      <p>{money(budget)} cap · {money(minBid)} minimum bid · {duration(lotSeconds)} per skater</p>
      <div className="waitingRoster" aria-live="polite">
        <b>{r.members.length<2?'Automatic roster size':<>{rosterSize(r.rules)} skaters · {forwards} F · {defence} D{flex?' · '+flex+' flex':''}</>}</b>
        <small>Locks at auction start</small>
        <small>{campNotice}</small>
      </div>
      <RoomInvite code={r.code} full={r.members.length>=managers}/>
      {r.members.map(m=><div className="line entry" key={m.id}><ManagerIdentity name={m.name} appearance={m.dailyAppearance}>{m.id===r.me?' (you)':''}</ManagerIdentity><span>Ready</span></div>)}
      {r.host&&r.members.length<2&&<small>Waiting for another manager</small>}
    </section>}
    {auction&&<Auction key={r.code+':'+(r.bank.current?.after??0)} {...{room:r,event,now,paused,busy,send,bidError,clearBidError}}/>}
    {(r.phase==='locked'||r.spectator)&&<Board key={r.code} room={r} event={event}/>}
    {r.phase==='void'&&<section className="card"><h2>Auction void</h2>
      <p>{r.members.length<2?'Fewer than two managers joined before the auction.':'Fewer than two managers signed a player.'}</p>
    </section>}
  </main>
}
