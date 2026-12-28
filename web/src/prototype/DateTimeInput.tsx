import { useState, type InputHTMLAttributes } from 'react';
import { CalendarDays } from 'lucide-react';
import { ScheduleTimePicker } from './ScheduleTimePicker';
import styles from './date-time-input.module.css';

type Props = Pick<InputHTMLAttributes<HTMLInputElement>, 'id' | 'required' | 'disabled' | 'aria-invalid' | 'aria-describedby' | 'onInvalid'> & {
  field: 'startsAt' | 'endsAt';
  value: string;
  minimum?: string;
  timeZone: string;
  locale: string;
  onValueChange: (value: string) => void;
};

export function DateTimeInput({ field, value, minimum, timeZone, locale, onValueChange, ...input }: Props) {
  const [open, setOpen] = useState(false);
  const show = !input.disabled && open;
  // A datetime-local input may open a native sheet on mobile even when click is cancelled.
  return <>
    <span className={styles.control}>
      <input {...input} type="text" autoComplete="off" placeholder="YYYY-MM-DD HH:mm:ss"
        value={value.replace('T', ' ')} data-minimum={minimum || undefined}
        aria-haspopup="dialog" aria-expanded={show}
        onChange={event => onValueChange(event.target.value.replace(' ', 'T'))}
        onClick={() => setOpen(true)}
        onKeyDown={event => {
          if (!event.nativeEvent.isComposing && (event.key === 'Enter' || event.key === 'F4' || (event.altKey && event.key === 'ArrowDown'))) {
            event.preventDefault();
            setOpen(true);
          }
        }} />
      <CalendarDays size={16} aria-hidden="true" />
    </span>
    {show && <ScheduleTimePicker field={field} value={value} minimum={minimum} timeZone={timeZone} locale={locale}
      onClose={() => setOpen(false)} onConfirm={next => { onValueChange(next); setOpen(false); }} />}
  </>;
}
