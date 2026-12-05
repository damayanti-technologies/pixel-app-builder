import { useEffect, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import {
  Layers3,
  LayoutGrid,
  Activity,
  BookOpen,
  PanelsTopLeft,
  Server,
  Database,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  ScanLine,
  CircleDot,
  PanelLeft,
  Search,
  Blocks,
} from "lucide-react";
import type { Health } from "@appdock/contracts";
import {
  Button,
  Input,
  Card,
  NavItem,
  Loading,
  ErrorState,
} from "./components/ui";
import { fetchHealth } from "./lib/health";

const modules = [
  {
    id: "web",
    icon: PanelsTopLeft,
    name: "Web application",
    stack: "React + TypeScript",
    text: "The responsive shell, navigation, and shared design system.",
    detail:
      "Vite serves the React application. Shared components and CSS tokens define controls, typography, and layouts. The web client calls the API through /api.",
  },
  {
    id: "api",
    icon: Server,
    name: "Backend API",
    stack: "Node.js + Express",
    text: "The service layer for validated requests and platform health.",
    detail:
      "Express exposes GET /api/health with a typed response. Requests receive a unique ID, security headers, and safe validation errors. Privileged operations belong in this service.",
  },
  {
    id: "firebase",
    icon: Database,
    name: "Firebase services",
    stack: "Auth · Firestore · Storage",
    text: "The integration layer for identity, project data, and file storage.",
    detail:
      "Web and Admin SDKs initialize separately when enabled. The API uses Application Default Credentials. Stage 1 defines future document types and creates no records.",
  },
];
const links = [
  ["/workspace", "Overview", LayoutGrid],
  ["/status", "System status", Activity],
  ["/architecture", "Architecture", BookOpen],
] as const;

function Architecture() {
  const [query, setQuery] = useState("");
  const filtered = modules.filter((m) =>
    (m.name + m.stack + m.detail).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <Heading
        title="Architecture"
        description="Explore the services behind AppDock."
      />
      <label className="search">
        <Search size={18} />
        <Input
          aria-label="Find a module"
          placeholder="Find a module"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {filtered.map((m) => (
        <article className="detail" key={m.id} id={m.id}>
          <m.icon />
          <h2>{m.name}</h2>
          <span className="stack">{m.stack}</span>
          <p>{m.detail}</p>
        </article>
      ))}
      {!filtered.length && <p role="status">No modules match your search.</p>}
    </>
  );
}

function Status({ full = false }: { full?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const [health, setHealth] = useState<Health | "loading" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
      .then((data) => {
        if (!controller.signal.aborted) setHealth(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHealth("error");
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <>
      {full && (
        <Heading
          title="System status"
          description="Live checks from the AppDock API."
        />
      )}
      <Card>
        <div className="status-head">
          <h2>
            <Activity size={21} />
            Service health
          </h2>
          <Button
            disabled={health === "loading"}
            onClick={() => {
              setHealth("loading");
              setAttempt((v) => v + 1);
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </Button>
        </div>
        {health === "loading" ? (
          <Loading />
        ) : health === "error" ? (
          <ErrorState>
            Couldn’t reach the API. Check the backend and refresh.
          </ErrorState>
        ) : (
          <div aria-live="polite">
            <div className="health-row">
              <span>
                Backend API <code>GET /api/health</code>
              </span>
              <strong className="online">Online</strong>
            </div>
            {full && (
              <div className="health-row">
                <span>Firebase Admin SDK</span>
                <strong>
                  {health.firebase === "disabled" ? "Disabled" : "Initialized"}
                </strong>
              </div>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
function Heading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="heading">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}
function Overview() {
  return (
    <>
      <Heading
        title="Workspace overview"
        description="An overview of your AppDock platform foundation."
      />
      <section className="hero">
        <div className="hero-copy">
          <span className="stage">
            <span />
            Stage 01
          </span>
          <h2>Platform foundation</h2>
          <p>
            The starting point for AppDock’s
            <br className="desktop" /> website-to-Android platform.
          </p>
          <Link to="/architecture">
            Explore architecture <ArrowRight size={16} />
          </Link>
        </div>
        <div aria-hidden="true" className="art">
          <div className="tile bottom" />
          <div className="tile middle" />
          <div className="tile top">
            <Layers3 size={66} strokeWidth={1.25} />
          </div>
        </div>
      </section>
      <div className="section-title">
        <h2>Foundation modules</h2>
        <Link to="/architecture">
          View architecture <ArrowRight size={15} />
        </Link>
      </div>
      <div className="modules">
        {modules.map((m) => (
          <Link className="module" key={m.id} to={"/architecture#" + m.id}>
            <div className="module-top">
              <span className={"icon " + m.id}>
                <m.icon size={22} />
              </span>
              <ArrowUpRight size={16} />
            </div>
            <h3>{m.name}</h3>
            <p>{m.text}</p>
            <span className="stack">{m.stack}</span>
          </Link>
        ))}
      </div>
      <Status />
    </>
  );
}
export function Foundation() {
  const { pathname, hash } = useLocation();
  const current =
    links.find(([to]) => to === pathname)?.[1] || "Page not found";
  useEffect(() => {
    document.title = current + " · AppDock";
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [current, hash]);
  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside>
        <Link className="brand" to="/">
          <span className="mark">
            <Layers3 />
          </span>
          AppDock
        </Link>
        <div className="nav-label">Workspace</div>
        <nav>
          {links.map(([to, label, icon]) => (
            <NavItem key={to} {...{ to, label, icon }} />
          ))}
        </nav>
        <div className="owner">
          <span>
            <Blocks size={19} />
          </span>
          <div>
            <b>Pixel &amp; Potential</b>
            <small>Damayanti Crest</small>
          </div>
        </div>
      </aside>
      <div className="body">
        <div className="bar">
          <div>
            <PanelLeft size={16} />
            <span>Workspace</span>
            <ChevronRight size={13} />
            {current}
          </div>
          <span className="dev">
            <i />
            In development
          </span>
        </div>
        <main id="content">
          <Routes>
            <Route path="/workspace" element={<Overview />} />
            <Route path="/status" element={<Status full />} />
            <Route path="/architecture" element={<Architecture />} />
            <Route
              path="*"
              element={
                <>
                  <Heading
                    title="Page not found"
                    description="This address doesn’t match a workspace page."
                  />
                  <Link to="/">Return to overview</Link>
                </>
              }
            />
          </Routes>
        </main>
        <footer>
          <span>
            <ScanLine size={14} />
            AppDock Foundation
          </span>
          <span>
            <CircleDot size={12} />
            Stage 1 of 9
          </span>
        </footer>
      </div>
    </div>
  );
}
