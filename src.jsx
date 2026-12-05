import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CONTACT_EMAIL = "damayanti.technologies@gmail.com";
const FORMSUBMIT_URL = `https://formsubmit.co/ajax/${CONTACT_EMAIL}`;

const links = [
  ["Home", "home"],
  ["Publish My App", "publish"],
];

function Brand() {
  return (
    <a href="#home" className="brand">
      <i>◈</i> Pixel App Builder
    </a>
  );
}

function Button({ to, children, secondary }) {
  return (
    <a className={"btn " + (secondary ? "light" : "")} href={"#" + to}>
      {children}
    </a>
  );
}

function Demo() {
  return (
    <div
      className="demo"
      aria-label="A sample Pixel & Possibility website and its Android app"
    >
      <div className="desk">
        <small>● ● ●　　Pixel &amp; Possibility</small>
        <div className="photo">
          <span>PIXEL &amp; POSSIBILITY</span>
          <strong>
            Create without
            <br />
            limits.
          </strong>
        </div>
      </div>
      <div className="phone">
        <small>9:41　 ▰</small>
        <div className="photo">
          <span>PIXEL &amp; POSSIBILITY</span>
          <strong>
            Create without
            <br />
            limits.
          </strong>
        </div>
        <b>Publish My App</b>
      </div>
      <div className="caption">
        Website <em>→</em> Android app
      </div>
    </div>
  );
}

function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">PIXEL &amp; POSSIBILITY</p>
          <h1>
            Publish Your <em>Android App.</em>
          </h1>
          <p>
            Share your app details with us and our team will handle the rest and
            contact you directly.
          </p>
          <Button to="publish">Publish My App</Button>
        </div>
        <Demo />
      </section>
      <section className="bio-card" aria-label="About Pixel App Builder">
        <div className="bio-head">
          <p className="eyebrow">BIO &amp; STUDIO</p>
          <h2>Pixel &amp; Possibility · Damayanti Technologies</h2>
        </div>
        <p>
          We help creators, startups, and businesses turn websites and ideas
          into polished, store-ready Android apps. From packaging and release
          signing to publishing guidance, every project is handled personally by
          our team.
        </p>
        <div className="bio-meta">
          <span>
            Direct Contact:{" "}
            <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          </span>
          <Button to="publish" secondary>
            Get Started
          </Button>
        </div>
      </section>
    </>
  );
}

function Field({ label, required = false, ...props }) {
  return (
    <label>
      {label}
      <input required={required} {...props} />
    </label>
  );
}

function PublishApp() {
  const [status, setStatus] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [fallbackMailto, setFallbackMailto] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setStatus({ type: "", text: "" });
    setFallbackMailto("");

    const subject = `Publish My App: ${data.appName || "New Request"}`;
    const bodyText = [
      `Full Name: ${data.name}`,
      `Email: ${data.email}`,
      `Phone: ${data.phone}`,
      `App Name: ${data.appName}`,
      `Website URL: ${data.website || "Not provided"}`,
      `Details:\n${data.details}`,
    ].join("\n");

    try {
      const res = await fetch(FORMSUBMIT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          _subject: subject,
          _template: "table",
          _captcha: "false",
          _replyto: data.email,
          name: data.name,
          email: data.email,
          phone: data.phone,
          appName: data.appName,
          website: data.website || "Not provided",
          details: data.details,
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || result.success === "false") {
        throw Error(result.message || "Could not send request.");
      }
      setStatus({
        type: "ok",
        text: `Submitted! Your app details have been sent to ${CONTACT_EMAIL}. We will contact you soon.`,
      });
      form.reset();
    } catch {
      const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
      setFallbackMailto(mailto);
      setStatus({
        type: "err",
        text: "Automatic submission could not connect right now. Use the email button below to send your details directly.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>Publish My App</h1>
      <p>
        Share your app details below. Everything goes directly to{" "}
        <strong>{CONTACT_EMAIL}</strong> and our team will contact you to get
        your app published.
      </p>

      <div className="details-box">
        <strong>What is included:</strong>
        <ul>
          <li>Android APK / App Bundle packaging from your website or idea</li>
          <li>App icon, name, and release signing configuration</li>
          <li>Publishing guidance and direct follow-up from our team</li>
        </ul>
      </div>

      <form onSubmit={handleSubmit}>
        <Field label="Full Name" name="name" maxLength="100" />
        <Field label="Email Address" name="email" type="email" />
        <Field
          label="Phone / WhatsApp Number"
          name="phone"
          type="tel"
          maxLength="35"
        />
        <Field label="App Name" name="appName" maxLength="100" />
        <Field
          label="Website URL"
          type="url"
          name="website"
          placeholder="https://example.com"
        />
        <label>
          App Details / Requirements
          <textarea
            name="details"
            maxLength="5000"
            placeholder="Describe your app, target audience, or any features you need..."
          />
        </label>
        <button disabled={busy}>{busy ? "Submitting…" : "Submit"}</button>
      </form>

      {status.text && (
        <p role="status" className={"notice " + status.type}>
          {status.text}
        </p>
      )}
      {fallbackMailto && (
        <a className="btn" href={fallbackMailto}>
          Send via Email App
        </a>
      )}
    </section>
  );
}

function App() {
  const [route, setRoute] = useState(location.hash.slice(1) || "home");

  useEffect(() => {
    const fn = () => setRoute(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);

  useEffect(() => {
    scrollTo(0, 0);
  }, [route]);

  return (
    <>
      <header>
        <Brand />
        <nav>
          {links.map(([n, k]) => (
            <a href={"#" + k} key={k}>
              {n}
            </a>
          ))}
        </nav>
        <Button to="publish">Publish My App</Button>
      </header>
      <main>
        {route === "publish" || route === "custom" ? <PublishApp /> : <Home />}
      </main>
      <footer>
        <Brand />
        <span>
          <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a> · Damayanti
          Technologies
        </span>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
