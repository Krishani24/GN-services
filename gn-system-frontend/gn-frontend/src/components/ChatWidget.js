// ── src/components/ChatWidget.js ─────────────────────────────────────────────
import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { chatbotAPI } from '../services/api';

export default function ChatWidget() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => [{ role: 'assistant', content: t('chat.greeting') }]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    // The welcome bubble is local UI text, not a provider conversation turn.
    const history = messages.slice(1).filter((m) => m.role === 'user' || m.role === 'assistant');
    const nextMessages = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setError('');
    setSending(true);

    try {
      const { data } = await chatbotAPI.sendMessage(text, history);
      setMessages((prev) => [...prev, { role: 'assistant', content: data.data.reply }]);
    } catch (err) {
      setError(err.response?.data?.message || t('chat.unavailable'));
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <>
      <button style={s.fab} onClick={() => setOpen((o) => !o)} title={t('chat.widgetTitle')}>
        {open ? '×' : '💬'}
      </button>

      {open && (
        <div style={s.panel}>
          <div style={s.header}>
            <span style={s.headerTitle}>{t('chat.widgetTitle')}</span>
            <button style={s.closeBtn} onClick={() => setOpen(false)}>×</button>
          </div>

          <div style={s.messages} ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} style={m.role === 'user' ? s.bubbleUserWrap : s.bubbleBotWrap}>
                <div style={m.role === 'user' ? s.bubbleUser : s.bubbleBot}>{m.content}</div>
              </div>
            ))}
            {sending && (
              <div style={s.bubbleBotWrap}>
                <div style={s.bubbleBot}>…</div>
              </div>
            )}
          </div>

          {error && <div style={s.error}>{error}</div>}

          <div style={s.inputRow}>
            <textarea
              style={s.textarea}
              rows={1}
              placeholder={t('chat.placeholder')}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={sending}
            />
            <button style={s.sendBtn} onClick={send} disabled={sending || !input.trim()}>
              {t('chat.send')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const s = {
  fab: {
    position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
    width: 56, height: 56, borderRadius: '50%', border: 'none',
    background: 'linear-gradient(135deg, #3b82f6, #0d2348)', color: '#fff',
    fontSize: 24, cursor: 'pointer', boxShadow: '0 6px 18px rgba(13,35,72,0.35)',
  },
  panel: {
    position: 'fixed', bottom: 92, right: 24, zIndex: 1000,
    width: 340, maxHeight: 480, display: 'flex', flexDirection: 'column',
    background: '#fff', border: '1px solid #dee8ff', borderRadius: 12,
    boxShadow: '0 12px 32px rgba(13,35,72,0.25)', overflow: 'hidden',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 14px', background: '#0d2348',
  },
  headerTitle: { color: '#fff', fontSize: 13, fontWeight: 700, letterSpacing: '0.04em' },
  closeBtn: { background: 'transparent', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer', lineHeight: 1 },
  messages: { flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 200 },
  bubbleUserWrap: { display: 'flex', justifyContent: 'flex-end' },
  bubbleBotWrap: { display: 'flex', justifyContent: 'flex-start' },
  bubbleUser: {
    maxWidth: '80%', background: '#3b82f6', color: '#fff',
    borderRadius: '10px 10px 2px 10px', padding: '8px 12px', fontSize: 13, whiteSpace: 'pre-wrap',
  },
  bubbleBot: {
    maxWidth: '80%', background: '#f0f3ff', color: '#111c2c',
    borderRadius: '10px 10px 10px 2px', padding: '8px 12px', fontSize: 13, whiteSpace: 'pre-wrap',
  },
  error: { padding: '0 12px 8px', color: '#dc2626', fontSize: 12 },
  inputRow: {
    display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #dee8ff',
  },
  textarea: {
    flex: 1, resize: 'none', border: '1px solid #dee8ff', borderRadius: 8,
    padding: '8px 10px', fontSize: 13, fontFamily: 'inherit', outline: 'none',
  },
  sendBtn: {
    border: 'none', borderRadius: 8, padding: '0 14px',
    background: '#0d2348', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
  },
};
