import type { ReactNode } from "react";
import { Icon } from "./ui";

export function Cover({ image, label, title, children }: { image: string; label: string; title: string; children: ReactNode }) {
  return (
    <section className="cover">
      <img className="cover-img" fetchPriority="high" src={`/training/${image}.webp`} alt="" />
      <span className="eyebrow">
        <Icon name="bolt" size={16} />
        {label}
      </span>
      <h2 className={title.length > 14 ? "long" : title.length > 9 ? "medium" : ""}>{title}</h2>
      {children}
    </section>
  );
}
