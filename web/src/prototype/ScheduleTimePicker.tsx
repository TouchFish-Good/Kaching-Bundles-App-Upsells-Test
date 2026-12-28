import { Fragment, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SelectionDialog } from './SelectionDialog';
import { workspaceText } from './admin-workspace-messages';
import { campaignText } from './campaign-editor-messages';
import { editorSaveBarText } from './editor-save-bar-messages';
import { fromDateTimeInput, toDateTimeInput, withSeconds } from './campaign-datetime';
import styles from '../pages/quantity-breaks.module.css';

type Props = {
  value: string;
  field: 'startsAt' | 'endsAt';
  minimum?: string;
  timeZone: string;
  locale: string;
  onClose: () => void;
  onConfirm: (value: string) => void;
};

const units = ['hour', 'minute', 'second'] as const;
const pad = (n: number) => String(n).padStart(2, '0');

export function ScheduleTimePicker({ field, value, minimum = '', timeZone, locale, onClose, onConfirm }: Props) {
  const title = campaignText(locale, field);
  const copy = editorSaveBarText(locale);
  const atLeastMinimum = (candidate: string) => candidate < minimum ? minimum : candidate;
  const [draft, setDraft] = useState(() => {
    if (fromDateTimeInput(value, undefined, timeZone)) return atLeastMinimum(withSeconds(value));
    return minimum || toDateTimeInput(new Date().toISOString(), timeZone);
  });
  const [month, setMonth] = useState(draft.slice(0, 7));
  const day = draft.slice(0, 10);
  // Calendar arithmetic uses UTC to keep the browser's time zone out of the grid.
  const first = new Date(month + '-01T00:00:00Z');
  const dateAt = (index: number) => new Date(first.getTime() + (index - 1) * 86_400_000);
  const days = 32 - dateAt(32).getUTCDate();
  const changeMonth = (index: number) => setMonth(dateAt(index).toISOString().slice(0, 7));
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options });
  const weekday = format({ weekday: 'short' });
  const fullDate = format({ dateStyle: 'long' });
  const [today, setToday] = useState(() => toDateTimeInput(new Date().toISOString(), timeZone).slice(0, 10));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function syncToday() {
      clearTimeout(timer);
      const local = toDateTimeInput(new Date().toISOString(), timeZone).slice(0, 10);
      setToday(local);
      const tomorrow = new Date(Date.parse(local + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      const midnight = fromDateTimeInput(tomorrow + 'T00:00:00', undefined, timeZone);
      timer = setTimeout(syncToday, midnight ? Math.max(1000, Date.parse(midnight) - Date.now()) : 60000);
    }
    syncToday();
    document.addEventListener('visibilitychange', syncToday);
    window.addEventListener('pageshow', syncToday);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncToday);
      window.removeEventListener('pageshow', syncToday);
    };
  }, [timeZone]);
  const todayDisabled = today < minimum.slice(0, 10);
  const chooseToday = () => {
    const current = toDateTimeInput(new Date().toISOString(), timeZone).slice(0, 10);
    setToday(current);
    if (current < minimum.slice(0, 10)) return;
    const next = atLeastMinimum(current + draft.slice(10));
    setDraft(next);
    setMonth(next.slice(0, 7));
  };
  const valid = Boolean(fromDateTimeInput(draft, undefined, timeZone));

  return <SelectionDialog portal ariaLabel={title} title={title} closeLabel={copy.cancel} onClose={onClose}
    footer={<>
      <button type="button" onClick={onClose}>{copy.cancel}</button>
      <button type="button" data-picker-today disabled={todayDisabled} onClick={chooseToday}>{copy.today}</button>
      <button type="button" className={styles.scopePickerConfirm} disabled={!valid} onClick={() => onConfirm(draft)}>{copy.confirm}</button>
    </>}>
    <div className={styles.endTimePicker}>
      <div className={styles.pickerMonth}>
        <button type="button" disabled={month === '0001-01' || month <= minimum.slice(0, 7)} aria-label={workspaceText(locale, 'previous')}
          onClick={() => changeMonth(0)}><ChevronLeft size={18} /></button>
        <strong aria-live="polite">{format({ year: 'numeric', month: 'long' }).format(first)}</strong>
        <button type="button" disabled={month === '9999-12'} aria-label={workspaceText(locale, 'next')}
          onClick={() => changeMonth(days + 1)}><ChevronRight size={18} /></button>
      </div>
      <div className={styles.pickerDays}>
        {Array.from({ length: 7 }, (_, index) => <span key={index}>{weekday.format(dateAt(1 - first.getUTCDay() + index))}</span>)}
        {Array.from({ length: days }, (_, index) => {
          const key = month + '-' + pad(index + 1);
          return <button key={key} type="button" data-day={key} data-dialog-autofocus={day === key || undefined}
            aria-label={fullDate.format(dateAt(index + 1))} aria-pressed={day === key} disabled={key < minimum.slice(0, 10)}
            style={index === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
            onClick={() => setDraft(atLeastMinimum(key + draft.slice(10)))}>{index + 1}</button>;
        })}
      </div>
      <div className={styles.pickerClock}>
        {units.map((unit, index) => {
          const offset = 11 + 3 * index;
          const prefix = draft.slice(0, offset);
          const label = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' })
            .formatToParts(1).find(part => part.type === 'unit')?.value;
          return <Fragment key={unit}>
            {index > 0 && <span aria-hidden="true">:</span>}
            <select aria-label={label || unit} value={draft.slice(offset, offset + 2)}
              onChange={event => setDraft(atLeastMinimum(prefix + event.target.value + draft.slice(offset + 2)))}>
              {Array.from({ length: index === 0 ? 24 : 60 }, (_, n) =>
                <option key={n} value={pad(n)} disabled={prefix + pad(n) < minimum.slice(0, offset + 2)}>{pad(n)}</option>)}
            </select>
          </Fragment>;
        })}
      </div>
      {!valid && <span role="alert">{campaignText(locale, field === 'startsAt' ? 'startRequired' : 'endRequired')}</span>}
    </div>
  </SelectionDialog>;
}
