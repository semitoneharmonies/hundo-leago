import { reportAggregateMetric } from '../analytics/aggregateMetrics.js';
import { useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { dailyRead, dailyWrite, roomPath } from './dailyApi.js';
import { useDailyChatMotion } from './useDailyChatMotion.js';
import { DailyAudioContext } from './dailyAudioContext.js';
import './DailyChat.css';

const noMessages = [];
function savedCursor(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// Tourno reuses the chat controls with a separate room API and opaque seat IDs.
export function DailyChat({ session, room, channel }) {
  const audio = useContext(DailyAudioContext);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [readCursors, setReadCursors] = useState({});
  const dialog = useRef(null), history = useRef(null), follow = useRef(true), request = useRef(null);
  const launcher = useRef(null);
  useDailyChatMotion(launcher, open);
  const visible = useRef(true);
  const titleId = useId(), inputId = useId(), unreadId = useId();
  const client = useQueryClient();
  const path = roomPath(room.id) + '/chat';
  const options = channel?.read ?? dailyRead(session, path);
  const viewer = channel?.viewer ?? session.user.id;
  const modal = Boolean(channel?.modal);
  const query = useQuery({ ...options, refetchInterval: open ? 5000 : 15000,
    refetchIntervalInBackground: false, retry: false });
  const forbidden = [401, 403, 404].includes(query.error?.status);
  const readOnly = query.data?.readOnly || ['finished', 'void', 'closed'].includes(room.phase);
  const messages = forbidden ? noMessages : query.data?.messages ?? noMessages;
  useEffect(() => audio?.watchChat(room.id), [audio, room.id]);
  useEffect(() => {
    if (!forbidden && Array.isArray(query.data?.messages)) audio?.observeChat(room.id, query.data.messages);
  }, [audio, room.id, query.data, forbidden]);
  const readKey = `hundo-${channel?.scope ?? 'daily'}:chat-read:${viewer}:${room.id}`;
  const cursor = readCursors[readKey] ?? savedCursor(readKey);
  const lastReadIndex = messages.findIndex(message => message.id === cursor);
  const unread = messages.slice(lastReadIndex + 1).filter(message => message.userId !== viewer).length;
  const markRead = useCallback(() => {
    const lastId = messages.at(-1)?.id;
    if (!lastId || lastId === cursor || document.hidden || !visible.current) return;
    setReadCursors(previous => ({ ...previous, [readKey]: lastId }));
    try { localStorage.setItem(readKey, lastId); } catch { /* Reading still works when device storage is unavailable. */ }
  }, [messages, cursor, readKey]);
  const send = useMutation({
    mutationFn: ({ value, key }) => channel ? channel.write({ text: value }, key) : dailyWrite(session, path, { text: value }, key),
    onSuccess: async (data, { value }) => {
      if (!channel) reportAggregateMetric("feature.daily_chat_send");
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      client.setQueryData(options.queryKey, old => old?.messages.length > data.messages.length ? old : data);
      setText(current => current === value ? '' : current);
      request.current = null;
      follow.current = true;
      void client.invalidateQueries({ queryKey: options.queryKey, exact: true });
    },
    onError: () => { void query.refetch(); },
  });
  const react = useMutation({
    mutationFn: input => channel ? channel.write(input, channel.newKey()) : dailyWrite(session, path + '/reactions', input, crypto.randomUUID()),
    onSuccess: () => client.invalidateQueries({ queryKey: options.queryKey, exact: true }),
    onError: () => { void query.refetch(); },
  });
  useEffect(() => {
    if (open) {
      if (modal) dialog.current?.showModal();
      else dialog.current?.show();
      dialog.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    else dialog.current?.close();
  }, [open, modal]);
  useEffect(() => {
    function readVisibleMessages() {
      if (open && follow.current && history.current && !document.hidden) {
        history.current.scrollTop = history.current.scrollHeight;
        markRead();
      }
    }
    readVisibleMessages();
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
      visible.current = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5);
      if (visible.current) readVisibleMessages();
    }, { threshold: 0.5 }) : null;
    if (open && dialog.current) observer?.observe(dialog.current);
    document.addEventListener('visibilitychange', readVisibleMessages);
    return () => { observer?.disconnect(); document.removeEventListener('visibilitychange', readVisibleMessages); };
  }, [open, markRead]);
  useEffect(() => {
    function readInAnotherTab(event) {
      if (event.key === readKey) setReadCursors(previous => ({ ...previous, [readKey]: event.newValue }));
    }
    window.addEventListener('storage', readInAnotherTab);
    return () => window.removeEventListener('storage', readInAnotherTab);
  }, [readKey]);
  function close() {
    setOpen(false);
    launcher.current?.focus();
  }
  function submit(event) {
    event.preventDefault();
    if (!text.trim() || text.length > 280 || readOnly || forbidden || send.isPending || !query.data) return;
    if (request.current?.value !== text) request.current = { value: text, key: channel ? channel.newKey() : crypto.randomUUID() };
    send.mutate(request.current);
  }
  return <>
    <button ref={launcher} type="button" className="hd-chat-launch" aria-label={`Chat in ${room.name}`} aria-haspopup="dialog"
      aria-expanded={open} aria-describedby={unread ? unreadId : undefined}
      title="Room chat" onClick={() => { if (!channel) reportAggregateMetric("feature.daily_chat_open"); follow.current = true; setOpen(true); }}>
      <span className="hd-chat-face" aria-hidden="true"><MessageCircle size={21}/><Sparkles className="hd-chat-sparkle" size={12}/></span>
      {unread > 0 && <span className="hd-chat-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {unread > 0 && <span className="hd-chat-unread-description" id={unreadId}>{unread} unread {unread === 1 ? 'message' : 'messages'}</span>}
    {open && !modal && <div className="hd-chat-shade" aria-hidden="true"/>}
    <dialog ref={dialog} className="hd-chat" aria-labelledby={titleId} onClose={() => setOpen(false)}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); close(); } }}>
      <header className="hd-chat-heading"><h2 id={titleId}>{room.name} · Chat</h2>
        <button type="button" className="hd-action" aria-label="Close chat" onClick={close}><X size={18} aria-hidden="true"/></button>
      </header>
      <div className="hd-chat-history" ref={history} role="log" aria-label="Room messages" aria-live="polite" aria-relevant="additions"
        onScroll={event => { const el = event.currentTarget; follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 60; if (open && follow.current) markRead(); }}>
        {query.isPending && <p role="status">Loading messages…</p>}
        {!forbidden && query.data?.messages.map(message => {
          const reactions = message.reactions || [];
          const mine = reactions.find(item => item.userId === viewer)?.reaction;
          const colour = /^#[0-9a-f]{6}$/i.test(message.usernameColour || '') ? message.usernameColour : undefined;
          return <article className="hd-chat-message" key={message.id} tabIndex={0} aria-label={`Message from ${message.username}`}
            onPointerDown={event => { if (event.pointerType === 'touch' && !event.target.closest('button,[data-reaction-badge]')) event.currentTarget.focus(); }}>
            <strong className="hd-chat-username" style={{ color: colour }}>{message.username}</strong>
            <span className="hd-chat-text">{message.text}</span>
            {['like', 'dislike'].map(value => {
              const names = reactions.filter(item => item.reaction === value).map(item => item.username);
              const Icon = value === 'like' ? ThumbsUp : ThumbsDown;
              const label = `${value === 'like' ? 'Liked' : 'Disliked'} by ${names.join(', ')}`;
              return names.length > 0 && <span className="hd-chat-reaction-badge" key={value} tabIndex={0}
                data-reaction-badge aria-label={label} onPointerDown={event => { if (event.pointerType === 'touch') event.currentTarget.focus(); }}>
                <Icon size={10} aria-hidden="true"/><span aria-hidden="true">{names.length}</span>
                <span className="hd-chat-reaction-names" role="tooltip">{label}</span>
              </span>;
            })}
            {!readOnly && message.userId !== viewer && <div className="hd-chat-reactions">
              {['like', 'dislike'].map(value => {
                const people = reactions.filter(item => item.reaction === value).map(item => item.username);
                const Icon = value === 'like' ? ThumbsUp : ThumbsDown;
                return <button key={value} type="button" aria-pressed={mine === value}
                  aria-label={`${value === 'like' ? 'Like' : 'Dislike'} message from ${message.username}`}
                  title={people.length ? `${value === 'like' ? 'Liked' : 'Disliked'} by ${people.join(', ')}` : value === 'like' ? 'Like' : 'Dislike'}
                  disabled={react.isPending}
                  onClick={() => react.mutate({ messageId: message.id, reaction: mine === value ? null : value })}>
                  <Icon size={12} aria-hidden="true"/>
                </button>;
              })}
            </div>}
          </article>;
        })}
        {!query.isPending && !forbidden && query.data?.messages.length === 0 && <p className="hd-chat-empty">No messages yet.</p>}
      </div>
      {(query.error || send.error || react.error) && <p className="hd-chat-error" role="alert">{react.error?.message || send.error?.message || query.error?.message}</p>}
      {readOnly ? <p className="hd-chat-readonly">Room complete · Chat is read-only.</p> : <form className="hd-chat-compose" onSubmit={submit}>
        <label htmlFor={inputId}>Message</label>
        <textarea id={inputId} rows={2} maxLength={280} value={text} disabled={forbidden || send.isPending || !query.data}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) submit(event);
          }}
          onChange={event => { setText(event.target.value); if (send.error) send.reset(); }} />
        <div><small>{text.length}/280</small><button type="submit" className="hd-action hd-primary"
          disabled={!text.trim() || forbidden || send.isPending || !query.data}>{send.isPending ? 'Sending…' : 'Send'}</button></div>
      </form>}
    </dialog>
  </>;
}
