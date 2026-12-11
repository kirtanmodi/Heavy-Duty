import { Link, useLocation } from "react-router-dom";
import { Icon } from "../Notes";
import { prefetchRoute } from "../../lib/routePrefetch";

const tabs = [
  ["/","Today","calendar"],
  ["/progress","Progress","progress"],
  ["/history","History","history"],
  ["/setup","Setup","setup"],
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/workout") || pathname.endsWith("/edit")) return null;
  const current = ["/exercises","/my-gym"].includes(pathname) ? "/setup" : pathname;
  return <nav className="app-width tab-bar" aria-label="Main">
    {tabs.map(([to,label,icon])=>{
      const warm=()=>prefetchRoute(to);
      return <Link key={to} to={to} aria-current={current===to?"page":undefined} onMouseEnter={warm} onFocus={warm} onTouchStart={warm}>
        <Icon name={icon}/>{label}
      </Link>
    })}
  </nav>
}