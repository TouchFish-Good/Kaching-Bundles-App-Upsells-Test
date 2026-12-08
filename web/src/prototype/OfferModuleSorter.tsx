import {useEffect, useRef, useState, type ReactNode} from 'react';
import {DndContext, DragOverlay, PointerSensor, closestCenter, pointerWithin, useSensor, type Modifier} from '@dnd-kit/core';
import {SortableContext, useSortable, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {GripVertical} from 'lucide-react';
import {offerModuleOrder, type OfferModuleConfig, type OfferModuleKind} from '../../../shared/offer-core.mjs';
import {offerText} from './offer-messages';
import {offerModuleOrderText} from './offer-module-order-messages';
import styles from './offer-module-sorter.module.css';

const withinModules: Modifier = ({transform, activatorEvent, containerNodeRect}) => {
 if (!containerNodeRect || !activatorEvent || !('clientY' in activatorEvent)) return {...transform, x: 0};
 const origin = Number(activatorEvent.clientY);
 return {...transform, x: 0, y: Math.min(containerNodeRect.bottom - origin - 1, Math.max(containerNodeRect.top - origin + 1, transform.y))};
};
type Props = {
 gifts: OfferModuleConfig;
 bundles: OfferModuleConfig;
 locale: string;
 onChange: (order: OfferModuleKind[]) => void;
 children: (kind: OfferModuleKind, control: ReactNode) => ReactNode;
};
export function OfferModuleSorter({gifts, bundles, locale, onChange, children}: Props) {
 const order = offerModuleOrder(gifts, bundles);
 const sensor = useSensor(PointerSensor, {activationConstraint: {distance: 6}});
 const [announcement, setAnnouncement] = useState('');
 const [activeKind, setActiveKind] = useState<OfferModuleKind | null>(null);
 const move = (kind: OfferModuleKind, to: number) => {
  const from = order.indexOf(kind);
  if (to < 0 || to >= order.length || to === from) return;
  const next = [...order]; next.splice(from, 1); next.splice(to, 0, kind);
  onChange(next);
  setAnnouncement(`${offerText(locale, kind)}: ${to + 1} / ${order.length}`);
 };
 return <DndContext sensors={[sensor]} collisionDetection={args => {const pointer = pointerWithin(args); return pointer.length ? pointer : closestCenter(args);}} modifiers={[withinModules]} onDragStart={({active}) => {if (order.includes(active.id as OfferModuleKind)) setActiveKind(active.id as OfferModuleKind);}} onDragCancel={() => setActiveKind(null)} onDragEnd={({active, over}) => {
  setActiveKind(null);
  if (over && active.id !== over.id && order.includes(active.id as OfferModuleKind) && order.includes(over.id as OfferModuleKind)) move(active.id as OfferModuleKind, order.indexOf(over.id as OfferModuleKind));
 }}><SortableContext items={order} strategy={verticalListSortingStrategy}>
  <div className={styles.stack} data-offer-module-sorter>{order.map((kind, index) => <SortableModule key={kind} kind={kind} index={index} locale={locale} onMove={to => move(kind, to)}>{control => children(kind, control)}</SortableModule>)}</div>
  <span className={styles.srOnly} role="status" aria-live="polite">{announcement}</span>
 </SortableContext><DragOverlay dropAnimation={null}>{activeKind && <div className={styles.dragPreview}><GripVertical size={16} aria-hidden="true" />{offerText(locale, activeKind)}</div>}</DragOverlay></DndContext>;
}
function SortableModule({kind, index, locale, onMove, children}: {kind: OfferModuleKind; index: number; locale: string; onMove: (to: number) => void; children: (control: ReactNode) => ReactNode}) {
 const {attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver} = useSortable({id: kind});
 const [open, setOpen] = useState(false);
 const controlRef = useRef<HTMLDivElement>(null);
 const buttonRef = useRef<HTMLButtonElement | null>(null);
 const menuRef = useRef<HTMLDivElement>(null);
 const copy = offerModuleOrderText(locale);
 const label = `${copy.reorder}: ${offerText(locale, kind)}`;
 const close = (focus = false) => {setOpen(false); if (focus) buttonRef.current?.focus();};
 const move = (to: number) => {close(); onMove(to); buttonRef.current?.focus();};
 useEffect(() => {
  if (!open) return;
  menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  const outside = (event: PointerEvent) => {if (!controlRef.current?.contains(event.target as Node)) setOpen(false);};
  document.addEventListener('pointerdown', outside);
  return () => document.removeEventListener('pointerdown', outside);
 }, [open]);
 const control = <div className={styles.control} ref={controlRef} onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);}}>
  <button type="button" ref={node => {buttonRef.current = node; setActivatorNodeRef(node);}} {...attributes} {...listeners} className={styles.handle} data-offer-module-handle={kind} aria-label={label} title={copy.hint} aria-haspopup="menu" aria-expanded={open} aria-controls={`offer-module-order-${kind}`} aria-describedby={`offer-module-order-hint-${kind}`} onClick={() => setOpen(value => !value)} onKeyDown={event => {
   if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {event.preventDefault(); move(index + (event.key === 'ArrowUp' ? -1 : 1));}
   if (event.key === 'Escape') close(true);
  }}><GripVertical size={16} aria-hidden="true" /></button>
  <span id={`offer-module-order-hint-${kind}`} className={styles.srOnly}>{copy.hint}</span>
  {open && <div id={`offer-module-order-${kind}`} ref={menuRef} className={styles.menu} role="menu" aria-label={label} onKeyDown={event => {
   if (event.key === 'Escape') {event.preventDefault(); event.stopPropagation(); close(true);}
   if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {event.preventDefault(); menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();}
  }}><button type="button" role="menuitem" disabled={index === 0} onClick={() => move(index - 1)}>{copy.up}</button><button type="button" role="menuitem" disabled={index === 1} onClick={() => move(index + 1)}>{copy.down}</button></div>}
 </div>;
 return <div ref={setNodeRef} className={`${styles.item} ${isDragging ? styles.dragging : ''}`} data-offer-module-sort={kind} data-drop-target={isOver && !isDragging || undefined} style={{transform: isDragging ? undefined : CSS.Transform.toString(transform), transition}}>{children(control)}</div>;
}
