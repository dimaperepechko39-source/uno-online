'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/realtime/client';
import { CHAT_MAX_LENGTH, type ChatMessage } from '@/lib/realtime/protocol';
import type { Locale, Messages } from '@/lib/i18n';
import { Avatar } from './Avatar';

/** Messages from one player less than 5 minutes apart are shown as one group. */
const GROUP_GAP_MS = 5 * 60_000;
const NICK_COLORS = ['red', 'blue', 'green', 'yellow'] as const;

function nickColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return NICK_COLORS[Math.abs(h) % NICK_COLORS.length];
}

function dayKey(at: number) {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** General chat on the home page (signed-in players). */
export function ChatBox({ m, locale, meId }: { m: Messages; locale: Locale; meId: string }) {
  const c = m.chat;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    const socket = getSocket();
    const join = () =>
      socket.emit('chat:join', (r) => {
        setMessages(r.messages);
        setCanModerate(r.canModerate);
      });
    const onMessage = (msg: ChatMessage) => {
      setMessages((all) => [...all.slice(-99), msg]);
      if (!stick.current && msg.userId !== meId) setUnseen((n) => n + 1);
    };
    const onDeleted = (id: number) =>
      setMessages((all) => all.map((x) => (x.id === id ? { ...x, text: '', deleted: true } : x)));
    join();
    socket.on('connect', join);
    socket.on('chat:message', onMessage);
    socket.on('chat:deleted', onDeleted);
    return () => {
      socket.off('connect', join);
      socket.off('chat:message', onMessage);
      socket.off('chat:deleted', onDeleted);
    };
  }, [meId]);

  const toBottom = (smooth = false) => {
    const el = list.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    stick.current = true;
    setUnseen(0);
  };

  // Keep the newest message in view unless the reader scrolled up.
  useEffect(() => {
    if (stick.current) toBottom();
  }, [messages]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    getSocket().emit('chat:send', value, (r) => {
      setSending(false);
      if (r.ok) {
        setText('');
        setError(null);
        stick.current = true;
      } else {
        setError((c.errors as Record<string, string>)[r.error] ?? c.errors.generic);
      }
    });
  };

  const tag = locale === 'uk' ? 'uk-UA' : 'en-GB';
  const time = new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'long' });
  const today = dayKey(Date.now());
  const yesterday = dayKey(Date.now() - 86_400_000);
  const dayLabel = (at: number) => {
    const k = dayKey(at);
    return k === today ? c.today : k === yesterday ? c.yesterday : date.format(at);
  };
  const left = CHAT_MAX_LENGTH - text.length;

  return (
    <section className="panel chat">
      <h2>{c.title}</h2>
      <div className="chat-window">
        <div
          className="chat-list"
          ref={list}
          role="log"
          aria-live="polite"
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            if (stick.current) setUnseen(0);
          }}
        >
          {messages.length === 0 && <p className="chat-empty">{c.empty}</p>}
          {messages.map((msg, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || dayKey(prev.at) !== dayKey(msg.at);
            const first = newDay || prev.userId !== msg.userId || msg.at - prev.at > GROUP_GAP_MS;
            const mine = msg.userId === meId;
            return (
              <Fragment key={msg.id}>
                {newDay && (
                  <div className="chat-day">
                    <span>{dayLabel(msg.at)}</span>
                  </div>
                )}
                <div className={`chat-msg${mine ? ' mine' : ''}${first ? ' first' : ''}`}>
                  {!mine && (
                    <div className="chat-ava">{first && <Avatar src={msg.image} name={msg.nickname} size={34} />}</div>
                  )}
                  <div className={`chat-bubble${msg.deleted ? ' deleted' : ''}`}>
                    {first && !mine && (
                      <a
                        href={`/${locale}/player/${encodeURIComponent(msg.nickname)}`}
                        className={`chat-nick c-${nickColor(msg.userId)}`}
                      >
                        {msg.nickname}
                      </a>
                    )}
                    <span className="chat-text">{msg.deleted ? c.deleted : msg.text}</span>
                    <span className="chat-time">{time.format(msg.at)}</span>
                  </div>
                  {canModerate && !msg.deleted && (
                    <button
                      type="button"
                      className="chat-del"
                      title={c.delete}
                      aria-label={`${c.delete}: ${msg.nickname}`}
                      onClick={() => getSocket().emit('chat:delete', msg.id)}
                    >
                      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              </Fragment>
            );
          })}
        </div>
        {unseen > 0 && (
          <button type="button" className="chat-new" onClick={() => toBottom(true)}>
            {c.newMessages} ({unseen}) ↓
          </button>
        )}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={c.placeholder}
          maxLength={CHAT_MAX_LENGTH}
          aria-label={c.placeholder}
        />
        {left <= 50 && <span className={`chat-left${left <= 10 ? ' low' : ''}`}>{left}</span>}
        <button className="chat-send" disabled={sending || !text.trim()} title={c.send} aria-label={c.send}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z" />
          </svg>
        </button>
      </form>
      {error && <p className="form-error small">{error}</p>}
    </section>
  );
}
