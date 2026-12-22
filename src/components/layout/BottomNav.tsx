import { Link, useLocation } from "react-router-dom";
import { prefetchRoute } from "../../lib/routePrefetch";
import { Icon } from "../ui";

const tabs = [
  ["/", "Today", "today"],
  ["/plan", "Plan", "plan"],
  ["/progress", "Progress", "progress"],
  ["/history", "History", "history"],
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/workout") || pathname.endsWith("/edit")) return null;
  return (
    <nav className="tabs" aria-label="Main">
      <div className="column">
        {tabs.map(([to, label, icon]) => {
          const warm = () => prefetchRoute(to);
          return (
            <Link key={to} to={to} aria-current={pathname === to ? "page" : undefined} onMouseEnter={warm} onFocus={warm} onTouchStart={warm}>
              <Icon name={icon} />{label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
