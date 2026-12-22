import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";

const paths = {
  today: "M12 3v3M12 18v3M3 12h3M18 12h3M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
  plan: "M4 6h16M4 12h11M4 18h7M18.5 14.5v7M15 18h7",
  progress: "M3 19h18M5 15l5-5 4 3 6-8",
  history: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  setup: "M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5h4v-5zM7 14.5v5h4v-5z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17 19 7",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  chevron: "M6 9l6 6 6-6",
  more: "M5 11h2v2H5zM11 11h2v2h-2zM17 11h2v2h-2z",
  swap: "M4 8h14l-3.5-3.5M20 16H6l3.5 3.5",
  shuffle: "M4 7h4l8 10h4M4 17h4l2.5-3M13.5 10 16 7h4M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5",
  skip: "M5 5l9 7-9 7zM18 5v14",
  lighter: "M4 12h16M8 16l4 4 4-4",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  lift: "M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12",
  gym: "M4 20V9l8-5 8 5v11zM9 20v-6h6v6",
  search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15.5 15.5 20 20",
  save: "M12 4v11M7 10l5 5 5-5M5 20h14",
  restore: "M5 5v5h5M5.5 10A7.5 7.5 0 1 1 4.6 14",
  list: "M4 6h16M4 12h16M4 18h16",
  heart: "M12 20 4.5 12.5a4.6 4.6 0 0 1 6.5-6.5l1 1 1-1a4.6 4.6 0 0 1 6.5 6.5z",
  moon: "M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.5Z",
};
export type IconName = keyof typeof paths;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" className="shrink-0">
      <path d={paths[name]} />
    </svg>
  );
}

export function Page({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  return <div className={bare ? "page bare" : "page"}>{children}</div>;
}

/** Top line of a page that sits below another page */
export function SubHeader({ to, back, title, action }: { to: string; back: string; title: string; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2">
      <Link to={to} className="link plain -ml-1.5 self-start"><Icon name="left" size={20} />{back}</Link>
      <div className="flex items-end justify-between gap-4">
        <h1 className="title">{title}</h1>
        {action}
      </div>
    </header>
  );
}

/** Bottom sheet, or a full page over the page with `full`. Uses the browser's own dialog for focus and Escape. */
export function Sheet({ title, children, onClose, full = false, action }: { title: string; children: ReactNode; onClose: () => void; full?: boolean; action?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={full ? "sheet full" : "sheet"}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientY < box.top || e.clientX < box.left || e.clientX > box.right) onClose();
      }}
    >
      <header className="-mb-1 flex items-center justify-between gap-3">
        <h2 className="h2">{title}</h2>
        <div className="-mr-2.5 flex items-center">
          {action}
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
      </header>
      {children}
    </dialog>
  );
}

export function Segments<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string; note?: string }[]; onChange: (value: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}{o.note && <small className="tnum">{o.note}</small>}
        </button>
      ))}
    </div>
  );
}

export function SwitchRow({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="row">
      <span className="grow">{label}{note && <span className="meta block">{note}</span>}</span>
      <span className="switch" />
    </button>
  );
}

export function Toast({ children, onClose, action }: { children: ReactNode; onClose: () => void; action?: { label: string; run: () => void } }) {
  useEffect(() => {
    const id = window.setTimeout(onClose, 6000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one timer per message; the parent gives each message its own key
  }, []);
  return (
    <div className="toast" role="status">
      <span className="grow">{children}</span>
      {action && <button onClick={() => { action.run(); onClose(); }}>{action.label}</button>}
      <button aria-label="Dismiss" className="!px-2.5" onClick={onClose}><Icon name="close" size={18} /></button>
    </div>
  );
}
