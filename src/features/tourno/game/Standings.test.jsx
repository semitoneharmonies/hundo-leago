import {fireEvent,render,screen,within} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {Room} from './Room'
import {defaultRules} from './rules.mjs'

vi.mock('./Bank',()=>({BankPanel:()=>null}))
vi.mock('./SkaterLeaders',()=>({SkaterLeaders:()=>null}))
vi.mock('./TournoAudio',()=>({TournoAudio:()=>null}))

const player={id:'a',name:'First Skater',position:'F',team:'CAN',remaining:true,after:0,price:5,goals:1,assists:0,points:1.25}
const home={id:'home',name:'North',points:1.25,bank:95,spent:5,remaining:1,roster:[player]}
const away={id:'away',name:'South',points:1,bank:96,spent:4,remaining:1,
  roster:[{...player,id:'b',name:'Other Skater',price:4,goals:0,assists:1,points:1}]}

function view(members=[home,away],code='AABB1234',changes={}){
  const room={code,phase:'locked',title:'Test',me:home.id,members,now:0,received:Date.now(),
    games:[{id:'G01'}],finals:0,rules:defaultRules(),bank:{rounds:[{after:20,name:'Quarterfinals'}]},
    ranked:members.map((m,i)=>({...m,rank:i+1})),...changes}
  return <Room room={room} event={{countries:{CAN:'Canada'}}}/>
}
const row=name=>screen.getByRole('button',{name})
const roster=name=>screen.getByRole('group',{name:name+' roster'})

it('keeps the room headline in away @ home order and labels live games once',()=>{
  const game={id:'G01',away:'USA',home:'CAN',result:{status:'live',awayScore:1,homeScore:3}}
  const {rerender}=render(view(undefined,undefined,{games:[game],provisional:1}))
  expect(screen.getByRole('heading',{name:/USA 1 @ 3 CAN · Live/})).toBeVisible()
  expect(screen.queryByText(/Provisional/)).toBeNull()
  const final={...game,id:'G02',result:{...game.result,status:'final'}}
  rerender(view(undefined,undefined,{games:[game,final],provisional:1,finals:1}))
  expect(screen.getByRole('heading',{name:/USA 1 @ 3 CAN · Final/})).toBeVisible()
  expect(screen.getByText('Live points')).toBeVisible()
})

it('opens each roster directly below its own manager and closes it independently',()=>{
  render(view())
  const first=row(/North/),second=row(/South/)
  expect(first).toHaveAttribute('aria-expanded','false')
  expect(screen.queryByText(player.name)).toBeNull()
  fireEvent.click(second)
  expect(second.nextElementSibling).toBe(roster('South'))
  expect(second).toHaveAttribute('aria-controls',roster('South').id)
  expect(within(roster('South')).getByText('Other Skater')).toBeVisible()
  expect(screen.getAllByText('South')).toHaveLength(1)
  fireEvent.click(first)
  expect(first.nextElementSibling).toBe(roster('North'))
  expect(roster('North').nextElementSibling).toBe(second)
  expect(within(roster('North')).getByText(player.name)).toBeVisible()
  fireEvent.click(second)
  expect(screen.queryByText('Other Skater')).toBeNull()
  expect(first).toHaveAttribute('aria-expanded','true')
})

it('keeps open rosters with the right manager across live rank changes and resets for a new room',()=>{
  const {rerender}=render(view())
  fireEvent.click(row(/South/))
  const higher={...away,points:2,roster:[{...away.roster[0],assists:2,points:2}]}
  rerender(view([higher,home]))
  expect(row(/South/).nextElementSibling).toBe(roster('South'))
  expect(roster('South').nextElementSibling).toBe(row(/North/))
  expect(within(roster('South')).getByText('2.00')).toBeVisible()
  expect(screen.queryByText(player.name)).toBeNull()
  rerender(view([higher,home],'BBCC2345'))
  expect(screen.queryByText('Other Skater')).toBeNull()
})

it('keeps replacement labels and retained points below the correct team',()=>{
  const replacement={...player,id:'c',after:20,name:'Replacement'}
  render(view([{...home,spent:10,bank:90,roster:[{...player,remaining:false},replacement]},away]))
  fireEvent.click(row(/North/))
  const detail=roster('North')
  expect(detail).toHaveTextContent('$10 spent')
  expect(detail).toHaveTextContent(/Replacement.*Signed · Quarterfinals.*Finished · Points retained.*First Skater/)
  expect(detail.querySelector('.finished')).toHaveTextContent('1.25')
})
