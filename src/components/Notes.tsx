import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";

const paths = {
  calendar: "M5 5h14a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  progress: "M2 18 9 10l5 4 8-10",
  history: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2.5",
  setup: "M3 5h11m4 0h3M3 12h3m4 0h11M3 19h9m4 0h5M18 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM16 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  plus: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM12 7v10M7 12h10",
  edit: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM7.5 16.5l.7-3L15 6.7l2.3 2.3-6.8 6.8-3 .7ZM13.7 8l2.3 2.3",
  leaf: "M4 21c2-4 5-7 11-10M6 18C.5 8 10 5 21 3c-.2 12-3.7 18.5-12 16",
  right:"m9 5 7 7-7 7", left:"m15 5-7 7 7 7", down:"m5 9 7 7 7-7", arrow:"M3 12h17m-7-7 7 7-7 7",
  check:"m5 12 5 5 9-10", close:"M6 6l12 12M6 18 18 6",
  lift:"M2 10v4m3-7v10m3-8v6m0-3h8m0-3v6m3-8v10m3-7v4",
  gym:"M3 21V9l9-6 9 6v12H3Zm5 0V11h8v10m-8-6h8",
  timer:"M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 2h4M12 10v4l3 2",
  swap:"M3 7h17l-4-4M21 17H4l4 4",
};

export function Icon({name, size=22}: {name:keyof typeof paths; size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d={paths[name]} /></svg>;
}

export function Back({to,children}:{to:string;children:ReactNode}){
  return <Link to={to} className="note-link -ml-2 self-start"><Icon name="left"/>{children}</Link>;
}

export function Sheet({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="note-sheet" aria-label={title} onCancel={onClose}
    onClick={e=>{if (e.target!==e.currentTarget) return;
      const b=e.currentTarget.getBoundingClientRect();
      if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) onClose();
    }}>
    <header><h2 className="section-title">{title}</h2><button className="btn-icon" aria-label="Close" onClick={onClose}><Icon name="close"/></button></header>
    {children}
  </dialog>
}