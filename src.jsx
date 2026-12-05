import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
const api = import.meta.env.VITE_API_URL;
async function request(path, options = {}) {
  if (!api)
    throw Error(
      "The live service is awaiting connection. Your information has not been sent.",
    );
  const r = await fetch(api + path, options);
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error ||
        "Request unavailable. Try again later.",
    );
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
  ["Build APK", "build"],
  ["Custom App Request", "custom"],
  ["About", "about"],
  ["Contact", "contact"],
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
const faqs = [
  [
    "How do I convert my website into an Android app?",
    "Enter your HTTPS website, choose an app name and package ID, then start the APK build.",
  ],
  [
    "Do I need an existing website?",
    "Yes for the APK builder. Choose Custom App Request if you are starting with an idea.",
  ],
  [
    "Do I need to create an account?",
    "The builder and custom app form work without an account.",
  ],
  [
    "How long does APK generation take?",
    "Build time depends on the queue and project. The builder reports each real stage.",
  ],
  [
    "Can I use my own application icon?",
    "Yes. Upload a PNG under 2 MiB, or use the default icon.",
  ],
  [
    "Will the app work without an internet connection?",
    "The WebView generally needs internet access. When a page fails to load, users can retry.",
  ],
  [
    "Can I publish my generated APK on Google Play?",
    "This APK is for direct installation. Google Play normally requires an Android App Bundle, release signing, testing and policy review.",
  ],
  [
    "Can Pixel & Potential develop a customized app?",
    "Yes. Send your requirements through the custom app request form.",
  ],
];
function Demo() {
  return (
    <div
      className="demo"
      aria-label="A sample Alpine Journal website and its Android app"
    >
      <div className="desk">
        <small>● ● ●　　alpine.journal</small>
        <div className="photo">
          <span>ALPINE JOURNAL</span>
          <strong>
            Into the
            <br />
            alpine.
          </strong>
        </div>
      </div>
      <div className="phone">
        <small>9:41　 ▰</small>
        <div className="photo">
          <span>FIELD JOURNAL</span>
          <strong>
            Into the
            <br />
            alpine.
          </strong>
        </div>
        <b>Above the treeline</b>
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
          <p className="eyebrow">PIXEL &amp; POTENTIAL</p>
          <h1>
            Turn Your Website Into an <em>Android App.</em>
          </h1>
          <p>
            Build your Android app from your existing website with a simple,
            straightforward process.
          </p>
          <Button to="build">Build My App</Button>{" "}
          <Button to="custom" secondary>
            Request a Custom App
          </Button>
        </div>
        <Demo />
      </section>
      <section>
        <h2>Choose your service</h2>
        <div className="cards">
          {[
            [
              "Website to APK",
              "Already have a website? Turn it into an Android application.",
              "Enter your URL, customize the app details, generate your APK and download it.",
              "Create APK",
              "build",
            ],
            [
              "Custom App Development",
              "Have an app idea? Tell us what you need, and our team will contact you.",
              "Share your requirements and contact details for a review by Pixel & Potential.",
              "Request an App",
              "custom",
            ],
          ].map(([t, p, d, b, to]) => (
            <article key={t}>
              <h3>{t}</h3>
              <p>{p}</p>
              <p>{d}</p>
              <Button to={to}>{b}</Button>
            </article>
          ))}
        </div>
      </section>
      <section>
        <h2>How it works</h2>
        <ol className="steps">
          <li>Enter your website URL</li>
          <li>Choose your app details</li>
          <li>Build and download your APK</li>
        </ol>
      </section>
      <section>
        <h2>Frequently asked questions</h2>
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section id="about">
        <h2>About Pixel &amp; Potential</h2>
        <p>
          Pixel App Builder is operated by Pixel &amp; Potential under Damayanti
          Technologies and Damayanti Crest.
        </p>
      </section>
      <section id="contact">
        <h2>Contact</h2>
        <p>
          Tell Pixel &amp; Potential about the Android app you have in mind.
        </p>
        <Button to="custom">Request a Custom App</Button>
      </section>
    </>
  );
}
function Field({ label, ...props }) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  );
}
function Custom() {
  const [msg, M] = useState(""),
    [busy, B] = useState(false);
  return (
    <section className="panel">
      <h1>Request a Custom App</h1>
      <p>Tell the Pixel &amp; Potential team what you want to build.</p>
      {!api && (
        <p className="notice">Online enquiry delivery is awaiting setup.</p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          B(true);
          try {
            await post("/enquiries", Object.fromEntries(new FormData(f)));
            M(
              "Request received. Pixel & Potential will review your idea and contact you.",
            );
            f.reset();
          } catch (x) {
            M(x.message);
          } finally {
            B(false);
          }
        }}
      >
        <Field label="Full Name" name="name" maxLength="100" />
        <Field label="Email Address" name="email" type="email" />
        <Field
          label="Phone Number"
          name="phone"
          type="tel"
          minLength="6"
          maxLength="35"
        />
        <label>
          Application Idea / Requirements
          <textarea name="idea" required minLength="10" maxLength="5000" />
        </label>
        <Field
          required={false}
          label="Existing Website URL (optional)"
          type="url"
          name="website"
        />
        <label>
          Additional Notes (optional)
          <textarea name="notes" maxLength="2000" />
        </label>
        <button disabled={busy}>Submit Request</button>
      </form>
      <p role="status">{msg}</p>
    </section>
  );
}
async function png(file) {
  if (!file?.size) return undefined;
  if (file.size > 2097152 || file.type !== "image/png")
    throw Error("Choose a PNG under 2 MiB.");
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
function Builder() {
  const [url, U] = useState(""),
    [step, S] = useState(1),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [pkg, P] = useState(""),
    [manual, A] = useState(false),
    [job, J] = useState(null),
    [result, R] = useState(null);
  useEffect(() => {
    if (!job) return;
    let active = true,
      t;
    async function poll() {
      try {
        const r = await (
          await request("/jobs/" + job.id, {
            headers: { Authorization: job.token },
          })
        ).json();
        if (!active) return;
        R(r);
        if (!["Ready to download", "Build failed"].includes(r.state))
          t = setTimeout(poll, 2000);
      } catch (e) {
        if (active) {
          M(e.message);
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
      <h1>Website to APK</h1>
      <p>
        {step === 1
          ? "Start with the public HTTPS address of your website."
          : step === 2
            ? "Choose how your Android app appears on a device."
            : "Keep this tab open to download your app."}
      </p>
      {!api && (
        <p className="notice">
          Online APK generation is awaiting connection to the build server.
        </p>
      )}
      {step < 3 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            B(true);
            M("");
            try {
              if (step === 1) {
                if (new URL(url).protocol !== "https:")
                  throw Error("Use an HTTPS website URL.");
                await post("/validate", { url });
                S(2);
              } else {
                const j = await post("/jobs", {
                  url,
                  name: f.get("name"),
                  packageId: pkg,
                  icon: await png(f.get("icon")),
                  splash: await png(f.get("splash")),
                });
                J(j);
                S(3);
              }
            } catch (x) {
              M(x.message);
            } finally {
              B(false);
            }
          }}
        >
          <Field
            label="Enter Your Website URL"
            type="url"
            placeholder="https://example.com"
            value={url}
            readOnly={step === 2}
            onChange={(e) => U(e.target.value)}
          />
          {step === 2 && (
            <>
              <button className="light" type="button" onClick={() => S(1)}>
                Change website
              </button>
              <Field
                label="Application Name"
                name="name"
                maxLength="50"
                onChange={(e) => {
                  if (!manual)
                    P(
                      "com.pixel.app" +
                        e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""),
                    );
                }}
              />
              <Field
                label="Package ID"
                value={pkg}
                onChange={(e) => {
                  A(true);
                  P(e.target.value);
                }}
              />
              <Field
                required={false}
                label="Application icon (optional PNG)"
                type="file"
                name="icon"
                accept="image/png"
              />
              <Field
                required={false}
                label="Splash screen (optional PNG)"
                type="file"
                name="splash"
                accept="image/png"
              />
            </>
          )}
          <button disabled={busy}>
            {busy ? "Working…" : step === 1 ? "Check website" : "Build APK"}
          </button>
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
                    M(x.message);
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
                J(null);
                R(null);
                S(1);
              }}
            >
              Edit and retry
            </button>
          )}
        </div>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
function App() {
  const [route, H] = useState(location.hash.slice(1) || "home");
  useEffect(() => {
    const fn = () => H(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    const el = document.getElementById(route);
    if (el) el.scrollIntoView();
    else scrollTo(0, 0);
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
        <Button to="build">Build Your App</Button>
      </header>
      <main>
        {route === "build" ? (
          <Builder />
        ) : route === "custom" ? (
          <Custom />
        ) : (
          <Home />
        )}
      </main>
      <footer>
        <Brand />
        <span>
          Pixel &amp; Potential · Damayanti Technologies · Damayanti Crest
        </span>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
