'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/Button/Button';
import BloodTypeBadge from '@/components/BloodTypeBadge/BloodTypeBadge';
import SidePanel from '@/components/SidePanel/SidePanel';
import { api, type ApiError, type StockGroup } from '@/lib/api';
import { plural, time } from '@/lib/format';
import styles from './chatbot.module.css';

interface Reply { answer: string; stock: StockGroup | null; links: { label: string; to: string }[]; at: string }
type Message = { id: number; from: 'user'; text: string } | { id: number; from: 'guide'; reply: Reply } | { id: number; from: 'error'; text: string; question: string };

const PROMPTS = ['Which blood types are low?', 'Who can receive O−?', 'How often can I give blood?', 'Where is the nearest centre to Nashik?'];
const TOPICS = ['Who can give blood?', 'Can A+ give to AB−?', 'How much B− is there?', 'Who sees my phone number?', 'How do I register?', 'What is Bombay blood?'];

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const next = useRef(1);
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages, busy]);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setMessages((m) => [...m.filter((x) => x.from !== 'error'), { id: next.current++, from: 'user', text: question }]);
    setText(''); setBusy(true);
    try { const reply = await api<Reply>('POST', '/assistant', { question }); setMessages((m) => [...m, { id: next.current++, from: 'guide', reply }]); }
    catch (e) { setMessages((m) => [...m, { id: next.current++, from: 'error', text: (e as ApiError).fields.question ?? (e as ApiError).message, question }]); }
    setBusy(false);
  };

  return (
    <div className={styles.container}>
      <main id="main" tabIndex={-1} className={styles.layout}>
        <SidePanel title="Try asking" label="Questions to try" className={styles.side}>
          <div className={styles.sideBody}>
          <Button size="sm" className={styles.newChatBtn} onClick={() => setMessages([])} disabled={!messages.length}>New Conversation</Button>
          <div className={styles.historyList}>{TOPICS.map((t) => <button key={t} className={styles.historyItem} disabled={busy} onClick={() => void ask(t)}><span className={styles.historyTitle}>{t}</span></button>)}</div>
          <p className={styles.about}>This is a simple guide, not an AI. It looks for words it knows and answers from the current stock and the donor rules. Questions are not stored.</p>
          </div>
        </SidePanel>
        <div className={styles.chatArea}>
          <div className={styles.messages} role="log" aria-label="Conversation" tabIndex={0}>
            <div className={styles.intro}><h1>BloodBridge Guide</h1><p>Ask about stock levels, which groups match, who can give blood, donation centres or your privacy. In an emergency, call <a href="tel:112">112</a>.</p></div>
            {messages.map((m) => (
              <div key={m.id} className={`${styles.messageRow} ${m.from === 'user' ? styles.userRow : styles.botRow}`}>
                <div className={`${styles.bubble} ${m.from === 'user' ? styles.userBubble : styles.botBubble}`}>
                  {m.from === 'user' ? m.text : m.from === 'error' ? <div role="alert"><p>{m.text}</p><button className={styles.link} onClick={() => void ask(m.question)}>Try again</button></div> : <>
                    <p>{m.reply.answer}</p>
                    {m.reply.stock && (
                      <div className={styles.queryResultCard}>
                        <span className={styles.queryCardTitle}><BloodTypeBadge type={m.reply.stock.blood_group} size="sm" /> Blood bank stock</span>
                        <div className={styles.queryStats}>
                          <div className={styles.queryStatsRow}><span>In stock</span><span>{plural(m.reply.stock.units, 'unit')}</span></div>
                          <div className={styles.queryStatsRow}><span>Target</span><span>{plural(m.reply.stock.target, 'unit')}</span></div>
                          <div className={styles.queryStatsRow}><span>Level</span><span style={{ textTransform: 'capitalize', color: m.reply.stock.level === 'critical' ? 'var(--crimson-text)' : `var(--status-${m.reply.stock.level})` }}>{m.reply.stock.level}</span></div>
                          <div className={styles.queryStatsRow}><span>Checked at</span><span>{time(new Date(m.reply.at))}</span></div>
                        </div>
                      </div>
                    )}
                    {m.reply.links.length > 0 && <p className={styles.links}>{m.reply.links.map((l) => <Link key={l.to} className={styles.link} href={l.to}>{l.label}</Link>)}</p>}
                  </>}
                </div>
              </div>
            ))}
            {busy && <div className={`${styles.messageRow} ${styles.botRow}`}><div className={`${styles.bubble} ${styles.botBubble}`}><div className={styles.typing} role="img" aria-label="Looking it up"><span className={styles.dot} /><span className={styles.dot} /><span className={styles.dot} /></div></div></div>}
            <div ref={end} />
          </div>
          <form className={styles.inputSection} onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
            <div className={styles.promptRow}>{PROMPTS.map((p) => <button key={p} type="button" disabled={busy} onClick={() => void ask(p)} className={styles.promptChip}>{p}</button>)}</div>
            <div className={styles.inputBox}>
              <textarea className={styles.textarea} aria-label="Your question" placeholder="Ask the guide a question" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(text); } }} />
              <Button size="sm" type="submit" disabled={busy || !text.trim()}>Send</Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
