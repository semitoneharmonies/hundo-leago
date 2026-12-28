import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DailyGuideGallery } from './DailyGuideGallery.jsx';
import './DailyHelp.css';

export function DailyHelp({ onOpen }) {
  const dialog = useRef(null);
  const [opened, setOpened] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  return <>
    <button type="button" className="hd-action" aria-haspopup="dialog"
      onClick={() => { dialog.current.showModal(); setOpened(true); onOpen?.(); }}>What is Hundo Daily?</button>
    <dialog ref={dialog} className="hd-help hd-visual-dialog hd-overview-dialog" aria-labelledby="hd-help-title" onClose={() => setOpened(false)}>
      <div className="hd-help-heading">
        <h2 id="hd-help-title">What is Hundo Daily?</h2>
        <button type="button" className="hd-action hd-guide-close" autoFocus aria-label="Close What is Hundo Daily?" title="Close"
          onClick={() => dialog.current.close()}><X size={24} aria-hidden="true"/></button>
      </div>
      {opened && <DailyGuideGallery onImageError={() => setImageFailed(true)} onPageChange={() => { dialog.current.scrollTop = 0; }}/>}
      {imageFailed && <p className="hd-guide-load-error" role="status">The image could not load. You can read the full guide below.</p>}
      <details className="hd-guide-transcript" open={imageFailed || undefined}>
      <summary>Read the guide as text</summary>
      <p className="hd-help-lead">Build a team. Watch the games. Win the night.</p>
      <p>Hundo Daily is free, one-day fantasy hockey. Join a room or open one with friends, then build your team in a live auction using players from that day’s NHL games.</p>
      <p>Guests can choose a name, join or open a room, bid and chat with other players. Return on the same browser to keep playing. Guest wins appear in room results and stay off the leaderboard.</p>
      <p>You have a $100 budget and seven roster spots. Decide who’s worth spending on, find a bargain, and put your lineup to the test. The creator chooses a cap savings bonus from 0% to 0.5% per $1 unspent, with 0.25% as the default. The highest total after the games wins.</p>
      <p>Play in one room or several, or watch a room without joining. The lobby groups rooms by their NHL game day. Each day is a fresh start.</p>
      <p>No season-long league is needed. The $100 is a fantasy game budget, not real money.</p>
      <details className="hd-help-details">
        <summary>How the auction works</summary>
        <section>
          <h3>Make your picks</h3>
          <p>Your seven spots are <strong>3 forwards, 2 defencemen and 2 flex</strong>. Either position can fill a flex spot. There are no goalies. The player pool shows who’s playing and their opponent.</p>
          <h3>Name your price</h3>
          <p>Hit Bid to put a player on the auction floor or join an auction already running. Bids are sealed: you can see how many bids there are, but only your own amount. You get one binding bid per player, so make it count. The highest bid wins when that player’s timer runs out.</p>
          <p>You cannot change or cancel a submitted bid. Equal bids are decided by submission order: the first submitted wins.</p>
          <p>New players start at a $1 minimum. Classic raises it by $1 every minute after the auction opens; Rapid raises it by $1 every 30 seconds. A player keeps the minimum from when their own auction opened. The minimum shown beside each player auction stays fixed.</p>
          <h3>Spend smart</h3>
          <p>A signing comes out of your budget. You can bid on several players at once; Daily reserves enough money and roster space in case you win them all. That keeps every bid within your budget and position limits.</p>
          <p>Leave yourself room to finish. Daily reserves only $1 for each other empty spot, so a legal early bid can leave too little cap for later minimums. That reserve does not guarantee you can fill all seven spots.</p>
          <p>At the default 0.25% rate, spend $60 and save $40 for a 10% boost. If your players earn 30 FP, your total becomes 33 FP. Check the room’s cap bonus label before joining; 0% turns the bonus off.</p>
          <h3>Watch the clock</h3>
          <p>The creator chooses Classic (30 minutes maximum with 120-second player auctions) or Rapid (10 minutes maximum with 60-second player auctions). Player timers cannot extend the room deadline. Only games starting at or after the planned auction end are included; games already started are excluded. Once active player auctions finish, a room can close early when every manager either has a full roster or cannot afford the current minimum. If the remaining bids fill the remaining roster needs and nobody can legally outbid them, those players are awarded immediately at the bid prices and the auction ends. A room with only one manager at the start is void, with no winner or leaderboard result. Room members get a reminder 10 minutes before the start. Any empty spots earn zero.</p>
          <h3>Follow the race</h3>
          <p>For a scheduled room to produce a result, at least two managers must be present when bidding starts, and at least two managers must have won a player by auction end. Otherwise the room is void, with no winner or leaderboard result.</p>
          <p>Your players earn fantasy points from goals, assists, shots, hits, blocks and other contributions. Check the standings and expand a manager’s name to see their roster and individual stats. Scores update as game stats arrive, with the winner confirmed after the day’s stats are collected.</p>
          <p>The cap bonus is added to your team total, not individual player stats. Zero or negative team FP earns no bonus. Existing rooms keep the scoring rules they were created with.</p>
          <h3>Watch and chat</h3>
          <p>You can watch a room’s auction and standings without taking a seat. The commissioner chooses at creation whether signed-in spectators can join the chat. Otherwise, chat is for room members only. Once standings are final, chat history remains available to its permitted viewers, but posting closes.</p>
        </section>
      </details>
      </details>
    </dialog>
  </>;
}
