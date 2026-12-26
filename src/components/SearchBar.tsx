import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/I18nContext';
import Icon from './Icon';

type SearchProps = { value: string; onChange: (value: string) => void; placeholder?: string };

function SearchBar({ value, onChange, placeholder }: SearchProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  const [composing, setComposing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => { setDraft(value); }, [value]);

  useEffect(() => {
    if (composing || draft.trim() === value) return;
    const timer = window.setTimeout(() => latest.current(draft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [draft, value, composing]);

  function submit(text: string) {
    setDraft(text);
    if (text.trim() !== value) onChange(text.trim());
  }

  const label = placeholder || t('collection.searchPlaceholder');
  return (
    <div role="search" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-300 focus-within:border-brand-300/60">
      <Icon name="search" size={17} className="shrink-0 text-brand-300" />
      <input
        ref={input}
        type="search"
        value={draft}
        onChange={event => event.target.value ? setDraft(event.target.value) : submit('')}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') submit(draft);
          if (event.key === 'Escape') submit('');
        }}
        placeholder={label}
        aria-label={label}
        title={placeholder || t('collection.searchHint')}
        className="h-6 w-full min-w-0 bg-transparent text-base text-slate-100 outline-hidden placeholder:text-sm max-[380px]:placeholder:text-xs placeholder:text-slate-500 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button type="button" onClick={() => { submit(''); input.current?.focus(); }}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-slate-400 hover:text-white" aria-label={t('collection.clearSearch')}>
          <Icon name="x" size={16} />
        </button>
      ) : null}
    </div>
  );
}

export default SearchBar;
