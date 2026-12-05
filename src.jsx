import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CONTACT_EMAIL = "damayanti.technologies@gmail.com";
const FORMSUBMIT_URL = `https://formsubmit.co/ajax/${CONTACT_EMAIL}`;
const api = import.meta.env.VITE_API_URL;

async function request(path, options = {}) {
  if (!api) {
    throw Error(
      "Direct APK generation is handled by our team right now. Please use Publish My App to submit your URL.",
    );
  }
  const r = await fetch(api + path, options);
  if (!r.ok) {
    throw Error(
      (await r.json().catch(() => ({}))).error ||
        "Request unavailable. Try again later.",
    );
  }
  return r;
}

const post = (path, v) =>
  request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(v),
  }).then((r) => r.json());

const links = [
  ["Home", "home"],
  ["Create APK", "build"],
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
      aria-label="A sample Trail Guide website and its Android app"
    >
      <div className="desk">
        <small>● ● ●　　Trail Guide</small>
        <div className="photo">
          <span>TRAIL GUIDE</span>
          <strong>
            Find your
            <br />
            next hike.
          </strong>
        </div>
      </div>
      <div className="phone">
        <small>9:41　 ▰</small>
        <div className="photo">
          <span>TRAIL GUIDE</span>
          <strong>
            Find your
            <br />
            next hike.
          </strong>
        </div>
        <b>Explore trails</b>
      </div>
      <div className="caption">
        Website <em>→</em> Android app
      </div>
    </div>
  );
}

function Home() {
  return (
    <section className="hero">
      <div>
        <p className="eyebrow">PIXEL &amp; POTENTIAL</p>
        <h1>
          Turn Your Website Into an <em>Android App.</em>
        </h1>
        <p>
          Create your Android APK or submit your app details to publish it with
          us. Simple, fast, and handled directly by our team.
        </p>
        <Button to="publish">Publish My App</Button>{" "}
        <Button to="build" secondary>
          Create APK
        </Button>
      </div>
      <Demo />
    </section>
  );
}

function Field({ label, required = true, ...props }) {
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
          minLength="6"
          maxLength="35"
        />
        <Field label="App Name" name="appName" maxLength="100" />
        <Field
          required={false}
          label="Website URL (optional)"
          type="url"
          name="website"
          placeholder="https://example.com"
        />
        <label>
          App Details / Requirements
          <textarea
            name="details"
            required
            minLength="10"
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

function Builder() {
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!job) return;
    let active = true;
    let t;
    async function poll() {
      try {
        const r = await (
          await request("/jobs/" + job.id, {
            headers: { Authorization: job.token },
          })
        ).json();
        if (!active) return;
        setResult(r);
        if (!["Ready to download", "Build failed"].includes(r.state)) {
          t = setTimeout(poll, 2000);
        }
      } catch (e) {
        if (active) {
          setMsg(e.message);
          t = setTimeout(poll, 5000);
        }
      }
    }
    poll();
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [job]);

  return (
    <section className="panel">
      <h1>Create APK</h1>
      <p>Enter your HTTPS website URL to generate an Android APK.</p>
      {!job && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMsg("");
            try {
              if (new URL(url).protocol !== "https:") {
                throw Error("Enter an HTTPS website URL.");
              }
              setJob(await post("/jobs", { url }));
            } catch (error) {
              setMsg(error.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label="Website URL"
            type="url"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button disabled={busy}>
            {busy ? "Validating website…" : "Generate APK"}
          </button>{" "}
          <Button to="publish" secondary>
            Publish My App Instead
          </Button>
        </form>
      )}
      {job && (
        <div>
          <h2>
            {result?.state === "Ready to download"
              ? "Your Android App Is Ready!"
              : result?.state || "Request received"}
          </h2>
          <p>
            {result?.name} · {result?.packageId}
          </p>
          {result?.size > 0 && (
            <>
              <p>
                {(result.size / 1024).toFixed(0)} KiB · Download available for
                24 hours
              </p>
              <button
                onClick={async () => {
                  try {
                    const blob = await (
                      await request("/jobs/" + job.id + "/download", {
                        headers: { Authorization: job.token },
                      })
                    ).blob();
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = result.packageId + ".apk";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                  } catch (x) {
                    setMsg(x.message);
                  }
                }}
              >
                Download APK
              </button>
            </>
          )}
          {result?.state === "Build failed" && (
            <button
              onClick={() => {
                setJob(null);
                setResult(null);
              }}
            >
              Edit and retry
            </button>
          )}
        </div>
      )}
      {msg && (
        <p role="status" className="notice">
          {msg}
        </p>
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
        {route === "build" ? (
          <Builder />
        ) : route === "publish" || route === "custom" ? (
          <PublishApp />
        ) : (
          <Home />
        )}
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
