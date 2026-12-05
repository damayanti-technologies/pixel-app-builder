import { Publishing } from "./Publishing";
import { useState, useEffect } from "react";

import type { Auth, User as FirebaseUser } from "firebase/auth";
import { Link, NavLink, Navigate, useLocation } from "react-router-dom";
import {
  BookOpen,
  Folder,
  FolderPlus,
  HelpCircle,
  History,
  LayoutGrid,
  Settings,
} from "lucide-react";
import type { User } from "@appdock/contracts";
import { Brand } from "../site/Sections";
import { Button, ErrorState } from "../components/ui";
import { Access, Consent, NameField } from "./Access";
import { customerRequest } from "./service";
import { BuildDetails } from "./Builds";
import { Editor } from "./editor/Editor";
import { ActivityPage } from "./Activity";
import { SignOut, SettingsPage } from "./Settings";
import "./customer.css";

const links = [
  ["/dashboard", "Overview", LayoutGrid],
  ["/dashboard/applications", "My Applications", Folder],
  ["/dashboard/new", "Create New Application", FolderPlus],
  ["/dashboard/history", "Application History", History],
  ["/dashboard/settings", "Account Settings", Settings],
  ["/dashboard/help", "Help and Support", HelpCircle],
] as const;
function PrivateArea({ user, page }: { user: FirebaseUser; page: string }) {
  const [profile, setProfile] = useState<User | null | undefined>(undefined),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setError("");
    setProfile(undefined);
    customerRequest<User | null>(user, "profile")
      .then((p) => {
        if (current) setProfile(p);
      })
      .catch(() => {
        if (current)
          setError(
            "Could not access your profile. Check your connection or sign in again.",
          );
      });
    return () => {
      current = false;
    };
  }, [user, attempt]);
  if (profile == null)
    return (
      <main className="customer-recovery">
        <Brand />
        {error && <ErrorState>{error}</ErrorState>}
        {profile === undefined ? (
          error ? (
            <Button onClick={() => retry((n) => n + 1)}>Retry profile</Button>
          ) : (
            <p role="status">Loading profile…</p>
          )
        ) : (
          <>
            <h1>Finish your profile</h1>
            <p>
              Your sign-in account exists. Complete your profile to open the
              dashboard.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                try {
                  setProfile(
                    await customerRequest<User>(user, "profile", "PUT", {
                      fullName: String(f.get("fullName")).trim(),
                      acceptedTermsAndPrivacy: f.get("accepted") === "on",
                    }),
                  );
                } catch {
                  setError(
                    "Your profile could not be saved. Retry here using the same account.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <NameField />
              <Consent />
              <Button
                disabled={busy}
                type="submit"
                className="customer-primary"
              >
                Save profile
              </Button>
            </form>
          </>
        )}
        <SignOut />
      </main>
    );
  const publishing =
    /^\/dashboard\/applications\/([a-zA-Z0-9_-]+)\/publishing(?:\/(listing|assets|privacy|checklist|downloads|guide))?$/.exec(
      page,
    );
  const projectRoute =
    /^\/dashboard\/applications\/([a-zA-Z0-9_-]+)(\/edit)?$/.exec(page);
  const buildRoute = /^\/dashboard\/builds\/([a-zA-Z0-9_-]+)$/.exec(page);
  const title = publishing
    ? "Publishing preparation"
    : buildRoute
      ? "Build details"
      : projectRoute
        ? projectRoute[2]
          ? "Edit configuration"
          : "Application details"
        : links.find(([url]) => url === page)?.[1];
  return (
    <div className="customer-shell">
      <a href="#customer-main" className="skip">
        Skip to content
      </a>
      <aside>
        <Brand />
        <div className="nav-label">Customer workspace</div>
        <nav aria-label="Customer workspace">
          {links.map(([url, label, Icon]) => (
            <NavLink key={url} to={url} end>
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <SignOut />
      </aside>
      <div className="customer-body">
        <header className="customer-bar">
          <span>Customer workspace</span>
          <Link to="/dashboard/settings">
            <i>{profile.fullName.slice(0, 1)}</i>
            {profile.fullName}
          </Link>
        </header>
        <main id="customer-main" tabIndex={-1}>
          <p className="kicker">
            {page === "/dashboard" ? "Overview" : "Workspace"}
          </p>
          <h1>
            {page === "/dashboard"
              ? "Welcome, " + profile.fullName
              : (title ?? "Page not found")}
          </h1>
          {page === "/dashboard" && (
            <p className="sub">
              Your applications and latest project activity.
            </p>
          )}
          {publishing ? (
            <Publishing
              key={publishing[1]}
              id={publishing[1]}
              section={publishing[2] || "overview"}
              user={user}
            />
          ) : buildRoute ? (
            <BuildDetails key={page} user={user} id={buildRoute[1]} />
          ) : page === "/dashboard/settings" ? (
            <SettingsPage profile={profile} user={user} onUpdate={setProfile} />
          ) : page === "/dashboard/new" || projectRoute ? (
            <Editor
              key={page}
              user={user}
              id={projectRoute?.[1]}
              view={!!projectRoute && !projectRoute[2]}
            />
          ) : page === "/dashboard/help" ? (
            <div className="customer-card">
              <BookOpen />
              <h2>Product help</h2>
              <p>
                Explore the product guide or prepare an enquiry for Pixel &amp;
                Potential.
              </p>
              <div className="customer-actions">
                <Link to="/faq">Read the FAQ</Link>
                <Link to="/contact">Contact options</Link>
              </div>
            </div>
          ) : title ? (
            <ActivityPage user={user} page={page} />
          ) : (
            <Link to="/dashboard">Return to overview</Link>
          )}
        </main>
      </div>
    </div>
  );
}
export default function Customer({
  auth,
  user,
}: {
  auth: Auth | null;
  user: FirebaseUser | null | undefined;
}) {
  const { pathname } = useLocation(),
    page = pathname.replace(/\/$/, "");
  useEffect(() => {
    document.title = page.startsWith("/dashboard/builds/")
      ? "Build details · AppDock"
      : (/^\/dashboard\/applications\/[^/]+\/edit$/.test(page)
          ? "Edit configuration"
          : /^\/dashboard\/applications\/[^/]+$/.test(page)
            ? "Application details"
            : (links.find(([p]) => p === page)?.[1] ??
              {
                "/login": "Login",
                "/signup": "Create an account",
                "/forgot-password": "Password recovery",
              }[page] ??
              "Workspace")) + " · AppDock";
    window.scrollTo(0, 0);
  }, [page]);
  if (user === undefined) return <p role="status">Restoring your session…</p>;
  if (page.startsWith("/dashboard"))
    return user ? (
      <PrivateArea key={user.uid} user={user} page={page} />
    ) : (
      <Navigate replace to="/login" />
    );
  return <Access key={page} auth={auth} user={user} path={page} />;
}
