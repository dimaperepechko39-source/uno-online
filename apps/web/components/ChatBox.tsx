'use client';

import { useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/realtime/client';
import { CHAT_MAX_LENGTH, type ChatMessage } from '@/lib/realtime/protocol';
import type { Locale, Messages } from '@/lib/i18n';
import { Avatar } from './Avatar';

/** General chat on the home page (signed-in players). */
export function ChatBox({ m, locale, meId }: { m: Messages; locale: Locale; meId: string }) {
  const c = m.chat;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [canModerate, setCanModerate] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    const socket = getSocket();
    const join = () =>
      socket.emit('chat:join', (r) => {
        setMessages(r.messages);
        setCanModerate(r.canModerate);
      });
    const onMessage = (msg: ChatMessage) => setMessages((all) => [...all.slice(-99), msg]);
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
  }, []);

  // Keep the newest message in view unless the reader scrolled up.
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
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

  const time = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

  return (
    <section className="panel chat">
      <h2>{c.title}</h2>
      <ul
        className="chat-list"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {messages.length === 0 && <li className="muted">{c.empty}</li>}
        {messages.map((msg) => (
          <li key={msg.id} className={msg.userId === meId ? 'mine' : undefined}>
            <Avatar src={msg.image} name={msg.nickname} size={24} />
            <div className="chat-body">
              <span className="chat-meta">
                <a href={`/${locale}/player/${encodeURIComponent(msg.nickname)}`} className="chat-nick">
                  {msg.nickname}
                </a>{' '}
                <span className="muted small">{time.format(msg.at)}</span>
                {canModerate && !msg.deleted && (
                  <button type="button" className="chat-del" onClick={() => getSocket().emit('chat:delete', msg.id)}>
                    {c.delete}
                  </button>
                )}
              </span>
              {msg.deleted ? <em className="muted small">{c.deleted}</em> : <span className="chat-text">{msg.text}</span>}
            </div>
          </li>
        ))}
      </ul>
      <form className="chat-form" onSubmit={send}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={c.placeholder}
          maxLength={CHAT_MAX_LENGTH}
          aria-label={c.placeholder}
        />
        <button className="btn btn-small btn-primary" disabled={sending || !text.trim()}>
          {c.send}
        </button>
      </form>
      {error && <p className="form-error small">{error}</p>}
    </section>
  );
}
