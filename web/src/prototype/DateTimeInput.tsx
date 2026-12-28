import type { InputHTMLAttributes } from 'react';
import styles from './date-time-input.module.css';

export function DateTimeInput({ className, onClick, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input step={1} {...props} type="datetime-local" className={`${styles.input}${className ? ` ${className}` : ''}`} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.currentTarget.disabled) return;
    try {
      event.currentTarget.showPicker?.();
    } catch {
      // Cross-origin embeds restrict showPicker; the native indicator still opens on click.
    }
  }} />;
}
