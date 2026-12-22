import { Link, useLocation } from "react-router-dom";
import { prefetchRoute } from "../../lib/routePrefetch";
import { useSettingsStore } from "../../store/settingsStore";
import { Icon } from "../ui";

const tabs = [
  ["/", "Today", "today"],
  ["/plan", "Plan", "plan"],
  ["/progress", "Progress", "progress"],
  ["/history", "History", "history"],
] as const;

export function BottomNav() {
  const { pathname } = useLocation();
  const toggle = () => useSettingsStore.getState().updateSettings({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" });
  if (pathname.startsWith("/workout") || pathname.endsWith("/edit")) return null;
  return (
    <header className="masthead">
      <div className="frame">
        <Link className="brand" to="/" aria-label="Heavy Duty home"><img src="/favicon.svg" alt="" width="35" height="35" />Heavy Duty</Link>
        <nav className="tabs" aria-label="Main">
          {tabs.map(([to, label, icon]) => {
            const warm = () => prefetchRoute(to);
            return (
              <Link key={to} to={to} aria-current={pathname === to ? "page" : undefined} onMouseEnter={warm} onFocus={warm} onTouchStart={warm}>
                <Icon name={icon} size={20} />{label}
              </Link>
            );
          })}
        </nav>
        <div className="tools">
          <button className="icon-btn theme-toggle" onClick={toggle} aria-label="Toggle light and dark theme"><Icon name="moon" /><Icon name="sun" /></button>
          <Link className="icon-btn" to="/setup" aria-label="Setup" onPointerDown={() => prefetchRoute("/setup")}><Icon name="gear" /></Link>
        </div>
      </div>
    </header>
  );
}
