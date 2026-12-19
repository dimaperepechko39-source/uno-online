'use client';

import { useActionState, useMemo, useState } from 'react';
import { saveChatFilterAction } from '@/app/[locale]/admin/actions';
import { censor, compileFilter, parseWordList, type ChatFilterSettings } from '@/lib/chatFilter';
import type { Messages } from '@/lib/i18n';

export function ChatFilterForm({ m, settings }: { m: Messages; settings: ChatFilterSettings }) {
  const t = m.admin.chatFilter;
  const [state, action, pending] = useActionState(saveChatFilterAction, null);
  const [words, setWords] = useState(settings.words.join('\n'));
  const [allow, setAllow] = useState(settings.allow.join('\n'));
  const [sample, setSample] = useState('');
  const preview = useMemo(() => {
    if (!sample.trim()) return '';
    return censor(sample, compileFilter({ words: parseWordList(words), allow: parseWordList(allow), mode: 'mask' })).text;
  }, [sample, words, allow]);

  return (
    <form action={action} className="form panel admin-form chat-filter-form">
      <p className="hint">{t.hint}</p>
      <label>
        {t.words} ({parseWordList(words).length})
        <textarea name="words" rows={12} value={words} onChange={(e) => setWords(e.target.value)} spellCheck={false} />
      </label>
      <label>
        {t.allow} ({parseWordList(allow).length})
        <textarea name="allow" rows={5} value={allow} onChange={(e) => setAllow(e.target.value)} spellCheck={false} />
      </label>
      <fieldset className="radio-row">
        <legend>{t.mode}</legend>
        <label className="check">
          <input type="radio" name="mode" value="mask" defaultChecked={settings.mode !== 'block'} /> {t.mask}
        </label>
        <label className="check">
          <input type="radio" name="mode" value="block" defaultChecked={settings.mode === 'block'} /> {t.block}
        </label>
      </fieldset>
      <label>
        {t.test}
        <input value={sample} onChange={(e) => setSample(e.target.value)} placeholder={t.testPlaceholder} />
      </label>
      {preview && (
        <p className="chat-filter-preview">
          {t.result}: <strong>{preview}</strong>
        </p>
      )}
      {state && (state.ok ? <p className="notice">{m.admin.settings.saved}</p> : <p className="form-error">{state.error}</p>)}
      <button className="btn btn-primary" disabled={pending}>
        {m.admin.settings.save}
      </button>
    </form>
  );
}
