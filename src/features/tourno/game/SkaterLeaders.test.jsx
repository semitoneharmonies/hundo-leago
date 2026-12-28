import {fireEvent,render,screen,within} from '@testing-library/react'
import {it,expect} from 'vitest'
import {SkaterLeaders} from './SkaterLeaders'

const countries={CZE:'Czechia',NOR:'Norway'}
function fixture(){
  const players=Array.from({length:61},(_,i)=>({
    id:'p'+i,name:'Skater '+i,position:i%2?'F':'D',team:i<55?'CZE':'NOR',
  }))
  const form=players.map(({id},i)=>({id,gp:1,goals:0,assists:0,points:0,...(
    i===2?{assists:5,points:5}:i===1?{goals:4,points:5.25}:i===6?{goals:1,points:1.25}:{}
  )}))
  const members=[{id:'a',name:'Home',roster:[{playerId:'p60',price:15},{playerId:'p59',price:2}]},
    {id:'b',name:'Away',roster:[{playerId:'p9',price:8}]}]
  return {players,form,members,me:'a',provisional:1}
}
const change=(name,value)=>fireEvent.change(screen.getByLabelText(name),{target:{value}})
const rows=()=>within(screen.getByRole('table')).getAllByRole('row').slice(1)

it('ranks hockey points first, supports FP order and shows tournament totals and ownership',()=>{
  render(<SkaterLeaders room={fixture()} countries={countries}/>)
  expect(rows()).toHaveLength(50)
  expect(rows()[0].cells[0].textContent).toContain('Skater 2')
  expect([...rows()[0].cells].slice(1).map(cell=>cell.textContent)).toEqual(['CZE','—','—','1','0','5','5','5.00'])
  fireEvent.click(screen.getByRole('button',{name:'Rank by fantasy points'}))
  expect(rows()[0].cells[0].textContent).toContain('Skater 1')
  expect(rows()[0].cells[8].textContent).toBe('5.25')
})

it('combines all three filters before cutting off, handles unowned, and respects live refresh',()=>{
  const r=fixture()
  const {rerender}=render(<SkaterLeaders room={r} countries={countries}/>)
  expect(screen.queryByText('Skater 60')).toBeNull()
  change('Position','D')
  change('Country','NOR')
  change('HT team','a')
  expect(rows()).toHaveLength(1)
  expect(rows()[0].cells[0].textContent).toContain('Skater 60')
  expect(rows()[0].cells[2].textContent).toBe('Home')
  const form=r.form.map(p=>p.id==='p60'?{...p,gpIncomplete:true,points:2.25,goals:1,assists:1}:p)
  rerender(<SkaterLeaders room={{...r,form}} countries={countries}/>)
  expect(rows()[0].cells[3].textContent).toBe('$15')
  expect(rows()[0].cells[4].textContent).toBe('1+')
  expect(rows()[0].cells[8].textContent).toBe('2.25')
  change('HT team','free')
  expect(rows()).toHaveLength(2)
  change('HT team','b')
  expect(screen.getByText('No skaters match these filters.')).toBeTruthy()
})

it('ranks the entire pool by signed salary, with unsigned players last in both directions',()=>{
  const r=fixture()
  r.players[2].price=99
  render(<SkaterLeaders room={r} countries={countries}/>)
  const salary=screen.getByRole('button',{name:'Rank by salary'})
  fireEvent.click(salary)
  const prices=()=>rows().slice(0,4).map(row=>row.cells[3].textContent)
  expect(prices()).toEqual(['$15','$8','$2','—'])
  expect(salary.parentElement).toHaveAttribute('aria-sort','descending')
  fireEvent.click(salary)
  expect(prices()).toEqual(['$2','$8','$15','—'])
  expect(salary.parentElement).toHaveAttribute('aria-sort','ascending')
})

it('sorts all scoring stats for spectators and keeps incomplete unknown GP last',()=>{
  const r=fixture()
  r.me=null
  r.form[0].gp=3
  r.form[1].gp=0
  r.form[1].gpIncomplete=true
  render(<SkaterLeaders room={r} countries={countries}/>)
  for(const [label,index] of [['games played',0],['goals',1],['assists',2],['points',2],['fantasy points',1]]){
    const button=screen.getByRole('button',{name:'Rank by '+label})
    fireEvent.click(button)
    expect(rows()[0].cells[0]).toHaveTextContent('Skater '+index)
    fireEvent.click(button)
    expect(button.parentElement).toHaveAttribute('aria-sort','ascending')
    if(label==='games played')expect(rows()[0].cells[4]).toHaveTextContent('1')
  }
})
