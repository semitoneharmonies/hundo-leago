import {fireEvent,render,screen,within} from '@testing-library/react'
import {it,expect,vi} from 'vitest'
import {Schedule} from './App'

vi.mock('./TournamentTree',()=>({TournamentTree:()=>null}))

const countries={CZE:'Czechia',NOR:'Norway'}
const game={date:'2026-12-26',time:'11:00',id:'G01',stage:'Preliminary',home:'CZE',away:'NOR'}
const first={team:'CZE',scorer:'Adam Benák',assists:['Vladimír Dravecký','Petr Tomek'],
  period:2,seconds:75,homeScore:1,awayScore:0}
const second={team:'NOR',scorer:'Tinus Luc Koblar',assists:[],period:3,seconds:938,homeScore:1,awayScore:1}
const live={status:'live',homeScore:1,awayScore:0,goals:[first]}
const show=result=><Schedule games={[{...game,result}]} countries={countries}/>
const toggle=()=>screen.getByRole('button',{name:/Czechia.*Goals/})
const rows=()=>within(screen.getByRole('list',{name:'Goals in order'})).getAllByRole('listitem')

it('keeps a game open across polls, with ordered assists, flags, running score and period clocks',()=>{
  const {rerender}=render(show(live))
  expect(toggle().getAttribute('aria-expanded')).toBe('false')
  expect(toggle()).toHaveAccessibleName(/Norway 0 at Czechia 1 · Live/)
  expect(within(toggle()).getByTitle('Away')).toHaveTextContent('Norway')
  expect(within(toggle()).getByTitle('Home')).toHaveTextContent('Czechia')
  expect(toggle()).toHaveTextContent('0 @ 1')
  expect(within(toggle()).getByText('Live')).toBeVisible()
  fireEvent.click(toggle())
  expect(toggle().getAttribute('aria-expanded')).toBe('true')
  expect(rows()).toHaveLength(1)
  expect(rows()[0].textContent).toContain('Adam Benák')
  expect(rows()[0].textContent).toContain('Vladimír Dravecký, Petr Tomek')
  expect(rows()[0].textContent).toContain('P201:15')
  expect(rows()[0]).toHaveTextContent('0–1')
  expect(within(rows()[0]).getByRole('img',{name:'Czechia'})).toBeTruthy()
  rerender(show({...live,awayScore:1,goals:[first,second]}))
  expect(rows()[1].textContent).toContain('Unassisted')
  expect(rows()[1].textContent).toContain('1–1')
  expect(within(rows()[1]).getByRole('img',{name:'Norway'})).toBeTruthy()
  rerender(show({...live,goals:undefined}))
  expect(screen.getByText('Goal details are pending.')).toBeTruthy()
  expect(screen.queryByText(first.scorer)).toBeNull()
  fireEvent.click(toggle())
  expect(screen.queryByText('Goal details are pending.')).toBeNull()
})

it('separates scoring periods once, skipping empty periods and grouping consecutive goals',()=>{
  const {rerender}=render(show(live))
  fireEvent.click(toggle())
  const breaks=()=>rows().map(row=>row.dataset.periodBreak==='true')
  expect(breaks()).toEqual([false])
  const opener={...first,period:1}
  rerender(show({...live,homeScore:2,awayScore:2,goals:[
    opener,{...first,homeScore:2},{...second,period:2,homeScore:2},{...second,homeScore:2,awayScore:2}
  ]}))
  expect(breaks()).toEqual([false,true,false,true])
  rerender(show({...live,awayScore:1,goals:[opener,second]}))
  expect(breaks()).toEqual([false,true])
})

it('handles scheduled, scoreless, overtime and shootout games without inventing a scorer',()=>{
  const {rerender}=render(show(null))
  expect(screen.queryByRole('button',{name:/Goals/})).toBeNull()
  expect(screen.getByText('@')).toBeVisible()
  expect(screen.queryByText('Live')).toBeNull()
  rerender(show({status:'live',homeScore:0,awayScore:0}))
  fireEvent.click(toggle())
  expect(screen.getByText('No goals yet.')).toBeTruthy()
  rerender(show({...live,status:'final',goals:[{...first,period:4,seconds:8}]}))
  expect(rows()[0].textContent).toContain('OT00:08')
  rerender(show({...live,status:'final',homeScore:2,awayScore:1,goals:[first,second],shootoutWinner:'CZE'}))
  expect(rows()).toHaveLength(3)
  expect(rows()[2].textContent).toContain('Shootout winner')
  expect(rows()[2].dataset.periodBreak).toBe('true')
  expect(toggle()).toHaveAccessibleName(/Norway 1 at Czechia 2 · Final/)
  expect(screen.queryByText('Live')).toBeNull()
  expect(rows()[2].textContent).toContain('1–2')
})

it('opens one game at a time and clears the selection when changing dates',()=>{
  const games=[{...game,result:live},{...game,id:'G02',result:live},{...game,date:'2026-12-27',id:'G05'}]
  render(<Schedule games={games} countries={countries}/>)
  const [a,b]=screen.getAllByRole('button',{name:/Goals/})
  fireEvent.click(a)
  fireEvent.click(b)
  expect(a.getAttribute('aria-expanded')).toBe('false')
  expect(b.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(screen.getByRole('button',{name:/Dec 27/i}))
  fireEvent.click(screen.getByRole('button',{name:/Dec 26/i}))
  expect(screen.queryByRole('list')).toBeNull()
})
