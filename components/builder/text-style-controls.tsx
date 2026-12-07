'use client';

import { Bold, Italic, Underline } from 'lucide-react';
import { useT } from '@/components/i18n';
import { TEXT_SIZE_LABELS, TEXT_SIZES, type TextSize, type TextStyle } from '@/lib/text-style';
import { cn } from '@/lib/utils';
import { PillRow } from './inspector';

const EMPHASIS = [
  { key: 'bold', label: 'Bold', Icon: Bold },
  { key: 'italic', label: 'Italic', Icon: Italic },
  { key: 'underline', label: 'Underline', Icon: Underline },
] as const;

/** Size plus bold / italic / underline for one piece of text (heading, text block, card title or message). */
export function TextStyleControls({ label, value, defaultSize = 'm', onChange }: { label: string; value: TextStyle | undefined; defaultSize?: TextSize; onChange: (patch: TextStyle) => void }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <PillRow label={label} value={value?.size ?? defaultSize} onChange={(size) => onChange({ size })} options={TEXT_SIZES.map((s) => ({ value: s, label: t(TEXT_SIZE_LABELS[s]) }))} />
      <div className="flex gap-1" role="group" aria-label={t('Text style')}>
        {EMPHASIS.map(({ key, label: name, Icon }) => {
          const on = !!value?.[key];
          return (
            <button
              key={key}
              type="button"
              aria-label={t(name)}
              aria-pressed={on}
              title={t(name)}
              onClick={() => onChange({ [key]: !on })}
              className={cn(
                'flex h-8 w-9 items-center justify-center rounded-md ring-1 ring-inset transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
                on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:text-slate-900 hover:ring-slate-400',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}
