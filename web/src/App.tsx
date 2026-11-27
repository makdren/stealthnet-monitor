import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Routes,
  Route,
  NavLink,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Activity,
  LayoutGrid,
  Map as MapIcon,
  Server,
  ChartNoAxesColumn,
  Users,
  Globe,
  Smartphone,
  TriangleAlert,
  FileText,
  Bell,
  Settings as SettingsIcon,
  Search,
  ChevronRight,
  Menu,
  X,
  LogIn,
  CheckCircle,
} from "lucide-react";
import { Provider, useStore, api } from "./data/store";
import { Overview, MapPage } from "./pages/Overview";
import {
  Nodes,
  Monitoring,
  Traffic,
  People,
  NodeDetail,
  UserDetail,
} from "./pages/Inventory";
import { Incidents, Torrents, ComplaintDetail } from "./pages/Events";
import { Alerts, Settings, AddNode } from "./pages/Settings";
import { Empty } from "./components/ui";
import { matchesCountry, countryName } from "./data/countries";
const nav = [
  { url: "/", text: "Обзор", icon: LayoutGrid },
  { url: "/map", text: "Карта", icon: MapIcon },
  { url: "/nodes", text: "Серверы и ноды", icon: Server },
  { url: "/monitoring", text: "Мониторинг", icon: Activity },
  { url: "/traffic", text: "Трафик", icon: ChartNoAxesColumn },
  { url: "/users", text: "Пользователи", icon: Users, section: "Пользователи" },
  { url: "/connections", text: "Подключения", icon: Globe },
  { url: "/devices", text: "Устройства", icon: Smartphone },
  {
    url: "/incidents",
    text: "Инциденты",
    icon: TriangleAlert,
    section: "События",
  },
  { url: "/torrents", text: "Торренты", icon: FileText },
];
const mobileLinks = [
  { to: "/", label: "Обзор", icon: LayoutGrid },
  { to: "/nodes", label: "Ноды", icon: Server },
  { to: "/map", label: "Карта", icon: MapIcon },
  { to: "/traffic", label: "Трафик", icon: ChartNoAxesColumn },
];
function Shell() {
  const { data, demo, setDemo, error, needsLogin, loading, refresh, notice } =
    useStore();
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const searchTerm = query.trim();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const closeMenu = useRef<HTMLButtonElement>(null);
  const restoreMenuFocus = useRef(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [remoteSearch, setRemoteSearch] = useState<{
    term: string;
    rows: { id: string; name: string }[];
    failed?: boolean;
  }>();
  const currentSearch =
    remoteSearch?.term === searchTerm ? remoteSearch : undefined;
  const searchPending = !demo && !needsLogin && !!searchTerm && !currentSearch;
  const searchStatus = searchPending
    ? "Поиск…"
    : currentSearch?.failed
      ? "Не удалось выполнить поиск"
      : "";
  useEffect(() => {
    if (demo || !searchOpen || !searchTerm || needsLogin) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ rows: { id: string; name: string }[] }>(
        "/inventory/user?limit=8&q=" + encodeURIComponent(searchTerm),
        { signal: controller.signal },
      )
        .then((v) => {
          if (controller.signal.aborted) return;
          setRemoteSearch({ term: searchTerm, rows: v.rows });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteSearch({ term: searchTerm, rows: [], failed: true });
          }
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm, demo, searchOpen, needsLogin]);
  useEffect(() => {
    if (!mobile) {
      if (restoreMenuFocus.current) menu.current?.focus();
      restoreMenuFocus.current = false;
      return;
    }
    closeMenu.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const screen = window.matchMedia(
      "(max-width: 760px), (max-width: 920px) and (max-height: 520px) and (pointer: coarse)",
    );
    const onResize = () => {
      if (!screen.matches) setMobile(false);
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
      }
    };
    screen.addEventListener("change", onResize);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.body.style.overflow = previousOverflow;
      screen.removeEventListener("change", onResize);
      document.removeEventListener("keydown", dismiss);
    };
  }, [mobile]);
  function closeDrawer() {
    restoreMenuFocus.current = true;
    setMobile(false);
  }
  function closeSearch() {
    setSearchOpen(false);
    setMobileSearch(false);
  }
  function openSearch() {
    if (!searchField.current?.getClientRects().length) {
      flushSync(() => setMobileSearch(true));
    }
    searchField.current?.focus();
    setSearchOpen(true);
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        event.defaultPrevented ||
        needsLogin ||
        mobile ||
        document.querySelector('[aria-modal="true"]') ||
        (event.target as HTMLElement | null)?.closest(
          "input, textarea, select, [contenteditable]",
        )
      ) {
        return;
      }
      event.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [needsLogin, mobile]);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    setMobile(false);
    closeSearch();
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const current =
    nav.find((n) =>
      n.url === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(n.url),
    )?.text ||
    (location.pathname.startsWith("/settings")
      ? "Настройки"
      : location.pathname.startsWith("/alerts")
        ? "Оповещения"
        : location.pathname === "/add-server"
          ? "Добавить сервер"
          : "Подробности");
  const activeIncidents = data.incidents.filter(
    (r) => r.status !== "resolved",
  ).length;
  const nodeCountries = new Map(
    data.nodes.filter((n) => n.code !== "xx").map((n) => [n.code, n.country]),
  );
  const results = searchTerm
    ? [
        ...data.nodes
          .filter((n) =>
            `${n.name} ${n.ip}`
              .toLowerCase()
              .includes(searchTerm.toLowerCase()),
          )
          .slice(0, 4)
          .map((n) => ({
            id: n.id,
            name: n.name + " · " + n.ip,
            to: "/nodes/" + n.id,
            type: "Нода",
          })),
        ...[...nodeCountries]
          .filter(([code, name]) => matchesCountry(searchTerm, code, name))
          .slice(0, 2)
          .map(([code]) => ({
            id: code,
            name: countryName(code),
            to: "/nodes?country=" + encodeURIComponent(code),
            type: "Страна",
          })),
        ...(demo
          ? data.users.filter((u) =>
              String(u.name).toLowerCase().includes(searchTerm.toLowerCase()),
            )
          : (currentSearch?.rows ?? [])
        )
          .slice(0, 4)
          .map((u) => ({
            id: String(u.id),
            name: String(u.name),
            to: "/users/" + u.id,
            type: "Пользователь",
          })),
      ]
    : [];
  const connectionSearch = "/connections?q=" + encodeURIComponent(searchTerm);
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/session", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setPassword("");
      setLoginError("");
      await refresh();
    } catch (e) {
      setLoginError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="app">
      <a className="skip-link" href="#main" inert={mobile}>
        К содержимому
      </a>
      {mobile && <div className="sidebar-scrim" onClick={closeDrawer} />}
      <aside
        id="sidebar"
        className={"sidebar " + (mobile ? "open" : "")}
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile ? true : undefined}
        aria-label={mobile ? "Меню панели" : undefined}
        onClick={(event) => {
          if (mobile && (event.target as Element).closest("a")) closeDrawer();
        }}
      >
        <Link className="brand" to="/">
          <Activity />
          <span>
            <b>stealthnet-monitor</b>
            <small>Remnawave</small>
          </span>
        </Link>
        <button
          ref={closeMenu}
          className="sidebar-close"
          aria-label="Закрыть меню"
          onClick={closeDrawer}
        >
          <X size={20} />
        </button>
        <nav aria-label="Основная навигация">
          {nav.map((n) => (
            <div key={n.url}>
              {n.section && <div className="nav-section">{n.section}</div>}
              <NavLink end={n.url === "/"} to={n.url}>
                <n.icon size={19} />
                <span>{n.text}</span>
                {n.url === "/incidents" && activeIncidents > 0 && (
                  <b
                    className="count"
                    aria-label={`Активных инцидентов: ${activeIncidents}`}
                  >
                    {activeIncidents}
                  </b>
                )}
              </NavLink>
            </div>
          ))}
        </nav>
        <nav className="bottom-nav" aria-label="Настройки">
          <NavLink to="/alerts">
            <Bell size={19} />
            Оповещения
          </NavLink>
          <NavLink to="/settings">
            <SettingsIcon size={19} />
            Настройки
          </NavLink>
        </nav>
        <Link to="/settings?tab=access" className="account">
          <span className="avatar">
            А<i />
          </span>
          <span>Администратор</span>
          <ChevronRight size={16} />
        </Link>
      </aside>
      <div className="workspace" inert={mobile}>
        <header className={"topbar" + (mobileSearch ? " searching" : "")}>
          <div className="mobile-brand">
            <Activity size={22} />
            <b>stealthnet-monitor</b>
          </div>
          <div className="breadcrumb">
            <span>Сеть</span>
            <span>/</span>
            <b>{current}</b>
          </div>
          <div
            id="panel-search"
            role="search"
            className="global-search"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setSearchOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                event.preventDefault();
                if (!mobileSearch) searchField.current?.focus();
                closeSearch();
                if (mobileSearch)
                  requestAnimationFrame(() => searchButton.current?.focus());
              }
              if (!searchTerm || !["ArrowDown", "ArrowUp"].includes(event.key))
                return;
              const links = Array.from(
                event.currentTarget.querySelectorAll<HTMLAnchorElement>(
                  ".search-results a",
                ),
              );
              if (!links.length) {
                if (event.target === searchField.current) setSearchOpen(true);
                return;
              }
              event.preventDefault();
              const index = links.indexOf(event.target as HTMLAnchorElement);
              if (event.key === "ArrowDown") {
                (index === links.length - 1
                  ? searchField.current
                  : links[index + 1]
                )?.focus();
              } else {
                (index === 0
                  ? searchField.current
                  : links[index === -1 ? links.length - 1 : index - 1]
                )?.focus();
              }
            }}
          >
            <Search size={18} aria-hidden="true" />
            <input
              ref={searchField}
              aria-label="Глобальный поиск"
              aria-keyshortcuts="/"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  searchOpen &&
                  searchTerm &&
                  (results.length > 0 || !searchPending)
                ) {
                  navigate(results[0]?.to ?? connectionSearch);
                  closeSearch();
                }
              }}
              placeholder="Нода, страна, имя или IP"
            />
            {!query && (
              <kbd className="search-shortcut" aria-hidden="true">
                /
              </kbd>
            )}
            <button
              type="button"
              className="mobile-search-close"
              aria-label="Закрыть поиск"
              onClick={() => {
                closeSearch();
                requestAnimationFrame(() => searchButton.current?.focus());
              }}
            >
              <X size={22} />
            </button>
            {searchOpen && searchTerm && (
              <div className="search-results">
                {results.map((r) => (
                  <Link key={r.type + r.id} to={r.to} onClick={closeSearch}>
                    <span>{r.name}</span>
                    <small>{r.type}</small>
                  </Link>
                ))}
                {searchStatus && !demo ? (
                  <p role="status">{searchStatus}</p>
                ) : (
                  !results.length && <p>Совпадений не найдено</p>
                )}
                <Link to={connectionSearch} onClick={closeSearch}>
                  Искать среди подключений →
                </Link>
              </div>
            )}
          </div>
          <button
            ref={searchButton}
            type="button"
            className="mobile-search-toggle"
            aria-label="Открыть поиск"
            aria-controls="panel-search"
            aria-expanded={mobileSearch}
            onClick={openSearch}
          >
            <Search size={22} />
          </button>
          <button
            className={"mode-badge " + (!demo ? "live" : "")}
            title="Переключить источник данных"
            onClick={() => setDemo(!demo)}
          >
            {demo ? "Демо-данные" : "Рабочий режим"}
          </button>
          <Link
            className="notification-bell"
            aria-label={
              activeIncidents
                ? `Активных инцидентов: ${activeIncidents}`
                : "Инциденты"
            }
            to="/incidents"
          >
            <Bell size={22} />
            {activeIncidents > 0 && <i />}
          </Link>
        </header>
        <main id="main" tabIndex={-1}>
          {!demo && needsLogin ? (
            <div className="login-wrap">
              <div className="panel login-panel">
                <Activity className="mint" size={42} />
                <h1>Рабочая панель</h1>
                <p className="muted">
                  Войдите с паролем владельца, указанным при установке.
                </p>
                <form onSubmit={login}>
                  <label>
                    Пароль
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  {loginError && (
                    <p role="alert" className="red">
                      {loginError}
                    </p>
                  )}
                  <button className="button primary full" disabled={busy}>
                    <LogIn size={18} />
                    {busy ? "Вход…" : "Войти"}
                  </button>
                </form>
                <button className="button full" onClick={() => setDemo(true)}>
                  Посмотреть демо
                </button>
              </div>
            </div>
          ) : loading && !data.updated_at ? (
            <div className="skeleton-page" aria-label="Загрузка данных">
              <div />
              <div />
              <div />
            </div>
          ) : (
            <>
              {!demo && error && (
                <div className="panel connection-warning" role="status">
                  <div>
                    <b>Не удалось обновить данные</b>
                    <p className="muted">
                      {data.updated_at
                        ? "Показаны последние полученные данные."
                        : error}
                    </p>
                  </div>
                  <button
                    className="button"
                    disabled={loading}
                    onClick={() => void refresh()}
                  >
                    Повторить
                  </button>
                </div>
              )}
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/map" element={<MapPage />} />
                <Route path="/nodes" element={<Nodes />} />
                <Route path="/nodes/:id" element={<NodeDetail />} />
                <Route path="/monitoring" element={<Monitoring />} />
                <Route path="/traffic" element={<Traffic />} />
                <Route path="/users" element={<People />} />
                <Route path="/users/:id" element={<UserDetail />} />
                <Route
                  path="/connections"
                  element={<People key="connections" kind="connections" />}
                />
                <Route
                  path="/devices"
                  element={<People key="devices" kind="devices" />}
                />
                <Route path="/incidents" element={<Incidents />} />
                <Route path="/torrents" element={<Torrents />} />
                <Route path="/complaints/:id" element={<ComplaintDetail />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/add-server" element={<AddNode />} />
                <Route
                  path="*"
                  element={
                    <Empty
                      title="Страница не найдена"
                      action={<Link to="/">На главную</Link>}
                    />
                  }
                />
              </Routes>
            </>
          )}
          <footer className="app-footer">
            <span>
              stealthnet-monitor <b>0.1.6</b>
            </span>
            {!demo && (data.geoip?.available || data.geoip?.asn_available) && (
              <a href="https://db-ip.com" target="_blank" rel="noreferrer">
                IP Geolocation by DB-IP
              </a>
            )}
            <span>
              {demo
                ? "Демонстрационные данные"
                : "Автообновление каждые 15 секунд"}
            </span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Быстрая навигация" inert={mobile}>
        {mobileLinks.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === "/"}>
            <Icon size={21} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          ref={menu}
          type="button"
          aria-label="Открыть меню"
          aria-controls="sidebar"
          className={
            mobileLinks.some(({ to }) =>
              to === "/"
                ? location.pathname === to
                : location.pathname === to ||
                  location.pathname.startsWith(to + "/"),
            )
              ? ""
              : "active"
          }
          aria-expanded={mobile}
          onClick={() => {
            closeSearch();
            setMobile(true);
          }}
        >
          <Menu size={21} aria-hidden="true" />
          <span>Ещё</span>
        </button>
      </nav>
      {notice && (
        <div className="toast" role="status">
          <CheckCircle size={19} />
          {notice}
        </div>
      )}
    </div>
  );
}
export default function App() {
  return (
    <Provider>
      <Shell />
    </Provider>
  );
}
