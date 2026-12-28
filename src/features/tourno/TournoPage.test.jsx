import {fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {MemoryRouter,Routes,Route} from 'react-router-dom'
import {beforeAll,expect,it,vi} from 'vitest'
import {SessionContext} from '../session/sessionContext.js'
import {defaultRules} from './game/rules.mjs'
import {TournoPage} from './TournoPage.jsx'

vi.mock('./TournoNotificationBell.jsx',()=>({TournoNotificationBell:()=>null}))
vi.mock('./game/TournoAudio.jsx',()=>({TournoAudio:()=>null}))
vi.mock('./game/TournamentTree.jsx',()=>({TournamentTree:()=>null}))
beforeAll(()=>{
  window.scrollTo=()=>{}
  HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}
  HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')}
})

const countries={CAN:'Canada',USA:'United States'}
const code='ABCD1234'
const skater={id:'player',name:'Example Skater',team:'CAN',position:'F'}
const manager={id:'seat',name:'Home',spent:6,roster:[{playerId:skater.id,price:6}]}
const ranked=[{...manager,rank:1,points:0,remaining:1,bank:94,
  roster:[{...skater,price:6,remaining:true,points:0,goals:0,assists:0,after:0}]}]
const room={phase:'locked',title:'Winter Cup',source:'provider',rules:defaultRules(),players:[skater],
  commissioner:manager.name,ranked,members:[manager],form:[{id:skater.id,goals:0,assists:0,points:0,gp:1}],
  games:[{id:'G01',date:'2026-12-26',home:'CAN',away:'USA',stage:'Preliminary',time:'11:00'}],
  now:Date.now(),finals:0,complete:false,bank:{rounds:[],eligible:[],opening:[],current:null},mine:{editsLeft:10}}

function mount(role,path='/tourno'){
  const messages=[{id:'old',userId:'other',username:'Away',text:'Great goal!'}]
  const request=vi.fn(async(path,options)=>{
    if(path.endsWith('/event'))return {data:{countries,featured:{memberCode:role==='manager'?code:null}}}
    if(path.endsWith('/profile'))return {data:{profile:{}},meta:{serverNowMs:Date.now()}}
    if(path.endsWith('/watch'))return {data:{countries,room:{...room,phase:'auction',endsAt:Date.now()+3600000,spectator:true,me:null}}}
    if(path.endsWith('/room?code='+code))return {data:{room:{...room,code,me:manager.id,lots:[]}}}
    if(path.endsWith('/chat?code='+code))return {data:{messages:[...messages]}}
    if(path.endsWith('/chat')){
      messages.push({id:'new',userId:manager.id,username:manager.name,text:options.body.text})
      return {data:{messages:[...messages]}}
    }
    throw new Error('Unexpected request '+path)
  })
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  const session={httpClient:{request},...(role==='guest'?{status:'unauthenticated',user:null}:
    {status:'authenticated',user:{id:'account',displayName:'Home'}})}
  render(<MemoryRouter initialEntries={[path]}>
    <QueryClientProvider client={client}><SessionContext.Provider value={session}>
      <Routes><Route path="/tourno" element={<TournoPage/>}/>
        <Route path="/tourno/rooms/:roomId" element={<TournoPage/>}/></Routes>
    </SessionContext.Provider></QueryClientProvider>
  </MemoryRouter>)
  return request
}

it.each(['guest','nonmember'])('shows %s the same public board, with no chat or auction writes',async role=>{
  const request=mount(role,'/tourno/rooms/ABCD1234')
  const banner=await screen.findByRole('region',{name:'World Juniors'})
  expect(banner).toHaveTextContent('Spectating · Read only')
  expect(screen.queryByRole('button',{name:/Chat in|Bid on|Create room|Join room/})).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:/Home/}))
  expect(screen.getByRole('group',{name:'Home roster'})).toHaveTextContent('$6')
  fireEvent.click(screen.getByRole('button',{name:'games'}))
  expect(screen.getByRole('heading',{name:'Schedule'})).toBeVisible()
  fireEvent.click(within(banner).getByRole('button',{name:'Rosters'}))
  fireEvent.click(screen.getByRole('link',{name:'Canada'}))
  expect(await screen.findByRole('heading',{name:'Forwards'})).toBeVisible()
  fireEvent.click(screen.getByRole('link',{name:'World Juniors'}))
  expect(await screen.findByRole('region',{name:'World Juniors'})).toBeVisible()
  expect(request.mock.calls.some(([url,options])=>/chat|command|room\?|reports/.test(url)||options.method==='POST')).toBe(false)
  if(role==='guest')expect(request.mock.calls.every(([url,options])=>url.endsWith('/watch')&&!options.authenticated)).toBe(true)
})

it('opens the single room for its manager and sends private chat using a room seat',async()=>{
  const request=mount('manager')
  const banner=await screen.findByRole('region',{name:'World Juniors'})
  expect(screen.queryByText('Play Tourno')).toBeNull()
  expect(screen.queryByRole('link',{name:'Lobby'})).toBeNull()
  const trigger=within(banner).getByRole('button',{name:'Chat in Winter Cup'})
  await waitFor(()=>expect(trigger).toHaveAccessibleDescription('1 unread message'))
  fireEvent.click(trigger)
  expect(await screen.findByText('Great goal!')).toBeVisible()
  fireEvent.change(screen.getByLabelText('Message'),{target:{value:'Nice pass!'}})
  fireEvent.click(screen.getByRole('button',{name:'Send'}))
  expect(await screen.findByText('Nice pass!')).toBeVisible()
  expect(request).toHaveBeenCalledWith('/api/v1/tourno/chat',expect.objectContaining({
    authenticated:true,method:'POST',body:{code,text:'Nice pass!'},idempotencyKey:expect.any(String)
  }))
  expect(screen.queryByRole('button',{name:/Like message from Home/})).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'Close chat'}))
  expect(screen.queryByRole('dialog')).toBeNull()
})
