import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Menu, X } from "lucide-react";
import { Brand, Footer, Home } from "./Sections";
import { sections } from "./content";
import "./site.css";

import { PublicPublishing, publicEdition } from "./PublishingGuide";
const pages: Record<string, [string, string]> = {
  "/publishing-guide": [
    "Prepare your Play listing",
    "Google Play publishing guide and listing preview.",
  ],
  "/privacy": [
    "Privacy Policy",
    "The AppDock privacy policy will be published here when it is ready.",
  ],
  "/terms": [
    "Terms and Conditions",
    "The AppDock terms and conditions will be published here when they are ready.",
  ],
};
function Header({ active, signedIn }: { active: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.key]);
  return (
    <header
      className="site-header"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="wrap header-row">
        <Brand />
        <nav
          id="site-nav"
          aria-label="Main"
          className={open ? "is-open" : ""}
          onClick={() => setOpen(false)}
        >
          {sections.map(([id, label]) => (
            <Link
              key={id}
              to={id === "home" ? "/" : "/#" + id}
              aria-current={active === id ? "location" : undefined}
            >
              {label}
            </Link>
          ))}
          {!signedIn && !publicEdition && (
            <Link className="mobile-login" to="/login">
              Login
            </Link>
          )}
        </nav>
        <div className="nav-actions">
          {!signedIn && !publicEdition && (
            <Link className="login" to="/login">
              Login
            </Link>
          )}
          <Link
            className="primary"
            to={
              publicEdition
                ? "/publishing-guide"
                : signedIn
                  ? "/dashboard"
                  : "/signup"
            }
          >
            {publicEdition
              ? "Publishing guide"
              : signedIn
                ? "Dashboard"
                : "Get Started"}{" "}
            <ArrowUpRight size={15} />
          </Link>
          <button
            className="hamburger"
            aria-controls="site-nav"
            aria-expanded={open}
            aria-label={open ? "Close navigation" : "Open navigation"}
            ref={toggle}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function PublicSite({ signedIn }: { signedIn: boolean }) {
  const { pathname, hash, key } = useLocation();
  const path = pathname.replace(/\/$/, "") || "/";
  const isHome = path === "/";
  const alias = sections.find(([id]) => "/" + id === path);
  const [active, setActive] = useState("home");
  const [title, description] = pages[path] || [
    "Page not found",
    "This address doesn’t match an AppDock page.",
  ];
  useEffect(() => {
    if (!isHome) return;
    const ids = [...sections.map(([id]) => id)]
      .map((id) => document.getElementById(id)!)
      .sort((a, b) => a.offsetTop - b.offsetTop);
    function onScroll() {
      let id = "home";
      for (const el of ids) {
        if (el.getBoundingClientRect().top > 120) break;
        id = el.id;
      }
      setActive(id);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHome]);
  useEffect(() => {
    document.title = isHome
      ? "AppDock · Turn Your Website Into an App"
      : title + " · AppDock";
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        isHome
          ? "Explore AppDock’s website-to-Android builder, customization tools, and publishing workflow."
          : description,
      );
    const el = hash && document.getElementById(hash.slice(1));
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    } else window.scrollTo({ top: 0, behavior: "instant" });
  }, [key, hash, isHome, title, description]);
  if (alias) return <Navigate replace to={"/#" + alias[0]} />;
  return (
    <div className="public">
      <a className="skip" href="#main-content">
        Skip to content
      </a>
      <Header signedIn={signedIn} active={isHome ? active : ""} />
      <main id="main-content" tabIndex={-1}>
        {isHome ? (
          <Home />
        ) : path === "/publishing-guide" ? (
          <PublicPublishing />
        ) : (
          <section className="wrap placeholder">
            <Brand />
            <h1>{title}</h1>
            <p>{description}</p>
            <Link className="secondary" to="/">
              <ArrowLeft size={16} />
              Back to home
            </Link>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
