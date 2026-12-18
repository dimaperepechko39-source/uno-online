'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/realtime/client';
import { CHAT_MAX_LENGTH, type ChatMessage } from '@/lib/realtime/protocol';
import type { Locale, Messages } from '@/lib/i18n';

const NICK_COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'cyan', 'orange', 'pink'] as const;
const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '😎', '🤔', '😏', '😅', '😉', '😜',
  '😢', '😭', '😡', '🤯', '😱', '🥳', '😴', '🙄', '🤝', '👍', '👎', '👏',
  '🙏', '💪', '👋', '✌️', '🔥', '❤️', '💔', '⭐', '🎉', '🏆', '🃏', '🎲',
  '🟥', '🟦', '🟩', '🟨', '➕', '🔄', '⛔', '💯', '⏰', '☕', '🍕', '🍺',
];
const IGNORE_KEY = 'uno:chat-ignore';

function nickColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return NICK_COLORS[Math.abs(h) % NICK_COLORS.length];
}

function dayKey(at: number) {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

const TwitchIcon = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
    <path fill="currentColor" d="M4 2 2.5 6v14h5v3h3l3-3h4l4.5-4.5V2H4zm15 12.5L16.5 17h-4L10 19.5V17H6V4h13v10.5zM15 7h2v5h-2V7zm-5 0h2v5h-2V7z" />
  </svg>
);

/** General chat on the home page (signed-in players): one line per message, like a stream chat. */
export function ChatBox({ m, locale, meId }: { m: Messages; locale: Locale; meId: string }) {
  const c = m.chat;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [online, setOnline] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    try {
      setIgnored(JSON.parse(localStorage.getItem(IGNORE_KEY) ?? '[]'));
    } catch {}
  }, []);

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
    socket.on('chat:online', setOnline);
    return () => {
      socket.off('connect', join);
      socket.off('chat:message', onMessage);
      socket.off('chat:deleted', onDeleted);
      socket.off('chat:online', setOnline);
    };
  }, [meId]);

  // Close the emoji picker on an outside click or Esc.
  useEffect(() => {
    if (!emojiOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!picker.current?.contains(e.target as Node)) setEmojiOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setEmojiOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [emojiOpen]);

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
  }, [messages, ignored]);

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

  const insertEmoji = (emoji: string) => {
    const el = input.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + emoji + text.slice(end)).slice(0, CHAT_MAX_LENGTH);
    setText(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = Math.min(start + emoji.length, next.length);
      el?.setSelectionRange(pos, pos);
    });
  };

  const toggleIgnore = (userId: string) => {
    const next = ignored.includes(userId) ? ignored.filter((x) => x !== userId) : [...ignored, userId];
    setIgnored(next);
    localStorage.setItem(IGNORE_KEY, JSON.stringify(next));
  };

  const tag = locale === 'uk' ? 'uk-UA' : 'en-GB';
  const time = new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(tag, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const left = CHAT_MAX_LENGTH - text.length;

  return (
    <section className="panel chat">
      <header className="chat-head">
        <h2>{c.title}</h2>
        {online !== null && (
          <span className="chat-online">
            <i aria-hidden="true" /> {online} {c.online}
          </span>
        )}
      </header>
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
            const muted = ignored.includes(msg.userId);
            return (
              <Fragment key={msg.id}>
                {newDay && (
                  <div className="chat-day">
                    <span>{date.format(msg.at)}</span>
                  </div>
                )}
                <div className={`chat-msg${msg.userId === meId ? ' mine' : ''}`}>
                  <span className="chat-time">{time.format(msg.at)}</span>{' '}
                  <a
                    href={`/${locale}/player/${encodeURIComponent(msg.nickname)}`}
                    className={`chat-nick c-${nickColor(msg.userId)}`}
                  >
                    {msg.nickname}
                  </a>
                  {msg.twitch && (
                    <span className="chat-badge twitch" title={c.badgeTwitch}>
                      <TwitchIcon />
                    </span>
                  )}
                  {msg.role !== 'user' && (
                    <span className={`chat-badge chat-staff${msg.role === 'admin' ? ' is-admin' : ''}`} title={m.admin.roles[msg.role]}>
                      {msg.role === 'admin' ? '⚡' : '🛡'}
                    </span>
                  )}
                  <span className="chat-badge rating" title={c.badgeRating}>
                    ★ {msg.rating}
                  </span>
                  <span className="chat-colon">:</span>{' '}
                  {msg.deleted ? (
                    <em className="chat-text deleted">{c.deleted}</em>
                  ) : muted ? (
                    <em className="chat-text deleted">{c.ignoredText}</em>
                  ) : (
                    <span className="chat-text">{msg.text}</span>
                  )}
                  <span className="chat-actions">
                    {msg.userId !== meId && (
                      <button
                        type="button"
                        title={muted ? c.unignore : c.ignore}
                        aria-label={`${muted ? c.unignore : c.ignore}: ${msg.nickname}`}
                        onClick={() => toggleIgnore(msg.userId)}
                      >
                        {muted ? '🔈' : '🔇'}
                      </button>
                    )}
                    {canModerate && !msg.deleted && (
                      <button
                        type="button"
                        className="danger"
                        title={c.delete}
                        aria-label={`${c.delete}: ${msg.nickname}`}
                        onClick={() => getSocket().emit('chat:delete', msg.id)}
                      >
                        🗑
                      </button>
                    )}
                  </span>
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
        <div className="chat-input">
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={c.placeholder}
            maxLength={CHAT_MAX_LENGTH}
            aria-label={c.placeholder}
          />
          {left <= 50 && <span className={`chat-left${left <= 10 ? ' low' : ''}`}>{left}</span>}
        </div>
        <div className="chat-emoji" ref={picker}>
          <button
            type="button"
            className="chat-icon-btn"
            title={c.emoji}
            aria-label={c.emoji}
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((v) => !v)}
          >
            😀
          </button>
          {emojiOpen && (
            <div className="chat-emoji-grid" role="listbox" aria-label={c.emoji}>
              {EMOJIS.map((e) => (
                <button key={e} type="button" onClick={() => insertEmoji(e)}>
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="chat-icon-btn chat-send" disabled={sending || !text.trim()} title={c.send} aria-label={c.send}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z" />
          </svg>
        </button>
      </form>
      {error && <p className="form-error small">{error}</p>}
    </section>
  );
}
