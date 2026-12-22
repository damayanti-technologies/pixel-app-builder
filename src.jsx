import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CONTACT_EMAIL = "damayanti.technologies@gmail.com";

const links = [
  ["Home", "home"],
  ["Publish My App", "publish"],
  ["Privacy Policy", "privacy"],
  ["Delete Account", "delete-account"],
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
  const [mailtoUrl, setMailtoUrl] = useState("");
  const [copiedText, setCopiedText] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));

    const subject = `Publish My App: ${data.appName || "New Request"}`;
    const bodyText = [
      "Hello Damayanti Technologies / Pixel App Builder Team,",
      "",
      "I would like to publish my app. Here are my details:",
      "",
      `Full Name: ${data.name || "Not provided"}`,
      `Email: ${data.email || "Not provided"}`,
      `Phone: ${data.phone || "Not provided"}`,
      `App Name: ${data.appName || "Not provided"}`,
      `Website URL: ${data.website || "Not provided"}`,
      `Details:\n${data.details || "Not provided"}`,
    ].join("\n");

    const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
    setMailtoUrl(mailto);
    setCopiedText(bodyText);
    setStatus({
      type: "ok",
      text: `Opening your email app to send your details to ${CONTACT_EMAIL}.`,
    });
    window.location.href = mailto;
  }

  async function handleCopy() {
    if (!copiedText) return;
    try {
      await navigator.clipboard.writeText(copiedText);
      setStatus({
        type: "ok",
        text: `Details copied! Paste and send them to ${CONTACT_EMAIL}.`,
      });
    } catch {
      setStatus({
        type: "err",
        text: `Please email your details directly to ${CONTACT_EMAIL}.`,
      });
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

      <form noValidate onSubmit={handleSubmit}>
        <Field label="Full Name" name="name" />
        <Field label="Email Address" name="email" type="text" />
        <Field
          label="Phone / WhatsApp Number"
          name="phone"
          type="text"
        />
        <Field label="App Name" name="appName" />
        <Field
          label="Website URL"
          type="text"
          name="website"
          placeholder="https://example.com"
        />
        <label>
          App Details / Requirements
          <textarea
            name="details"
            placeholder="Describe your app, target audience, or any features you need..."
          />
        </label>
        <button type="submit">Submit</button>
      </form>

      {status.text && (
        <p role="status" className={"notice " + status.type}>
          {status.text}
        </p>
      )}
      {mailtoUrl && (
        <div className="footer-links">
          <a className="btn" href={mailtoUrl}>
            Open Email App
          </a>
          <button type="button" className="light" onClick={handleCopy}>
            Copy Details
          </button>
        </div>
      )}
    </section>
  );
}

function PrivacyPolicy() {
  return (
    <section className="panel policy">
      <h1>Privacy Policy</h1>
      <p className="policy-meta">
        <strong>Effective Date:</strong> 6 December 2026
        <br />
        <strong>Application:</strong> Pixel App Builder
        <br />
        <strong>Brand:</strong> Pixel &amp; Potential
      </p>
      <p>
        At Pixel &amp; Potential, we respect your privacy and are committed to
        protecting your personal information. This Privacy Policy explains what
        information Pixel App Builder collects, how it is used, and how it is
        protected when you use our application.
      </p>
      <p>
        By using Pixel App Builder, you agree to the practices described in this
        Privacy Policy.
      </p>

      <h2>1. Information We Collect</h2>
      <p>
        When you use Pixel App Builder, we may collect the following information
        that you voluntarily provide:
      </p>
      <ul>
        <li>
          <strong>Website Information:</strong> Website URL and related details
          submitted for app creation or publishing requests.
        </li>
        <li>
          <strong>Contact Information:</strong> Your name, email address,
          phone number or other contact details you choose to provide.
        </li>
        <li>
          <strong>Request Information:</strong> Additional information, messages
          or instructions submitted through the application.
        </li>
      </ul>
      <p>
        We collect only the information necessary to process your requests and
        communicate with you.
      </p>

      <h2>2. How We Use Your Information</h2>
      <p>The information collected may be used for the following purposes:</p>
      <ul>
        <li>To receive and review website-to-app requests.</li>
        <li>To contact users regarding their submissions.</li>
        <li>To evaluate website compatibility and publishing requirements.</li>
        <li>To provide updates about submitted requests.</li>
        <li>To improve our services and application experience.</li>
        <li>To respond to questions, feedback and support requests.</li>
      </ul>

      <h2>3. Information Sharing</h2>
      <p>
        We do not sell or rent your personal information to third parties.
      </p>
      <p>
        Your information may be shared with authorized team members or service
        providers when necessary to process your requests, operate our services
        or provide technical support.
      </p>
      <p>
        Information may also be disclosed when required by applicable laws or
        legal obligations.
      </p>

      <h2>4. Data Storage and Security</h2>
      <p>
        We take reasonable technical and organizational measures to protect the
        information submitted through Pixel App Builder against unauthorized
        access, misuse, alteration or disclosure.
      </p>
      <p>
        However, no method of electronic storage or transmission over the
        internet can be guaranteed to be completely secure.
      </p>

      <h2>5. Data Retention</h2>
      <p>
        We retain submitted information only for as long as reasonably necessary
        to fulfil the purposes described in this policy, including processing
        requests, providing support and meeting applicable legal requirements.
      </p>
      <p>
        You may contact us to request the deletion of your submitted personal
        information, subject to applicable legal obligations.
      </p>

      <h2>6. Third-Party Services &amp; Advertising (Google AdMob)</h2>
      <p>
        Pixel App Builder may rely on third-party services for hosting,
        communication, data processing, analytics, advertising, or other
        operational purposes.
      </p>
      <p>
        Specifically, our Android application may display advertisements served
        by <strong>Google AdMob</strong>. Google AdMob and its partners may use
        device identifiers (such as the Android Advertising ID), cookies, or
        similar technologies to deliver, measure, and improve ads in accordance
        with{" "}
        <a
          href="https://policies.google.com/privacy"
          target="_blank"
          rel="noreferrer"
        >
          Google&apos;s Privacy Policy
        </a>
        .
      </p>
      <p>
        You can opt out of personalized advertising at any time through your
        Android device settings (<strong>Settings → Google → Ads</strong>) or by
        visiting Google&apos;s Ad Settings. We encourage users to review the
        privacy policies of relevant third-party services.
      </p>

      <h2>7. External Websites</h2>
      <p>
        Our application may allow users to submit or access external website
        URLs.
      </p>
      <p>
        Pixel App Builder does not control the privacy practices, content or
        security of external websites. Users should review the privacy policies
        of those websites independently.
      </p>

      <h2>8. Children&apos;s Privacy (Safe for All Ages)</h2>
      <p>
        Pixel App Builder is safe for users of all ages, including children
        under the age of 13. The application does not contain age-restricted
        content or personalized/targeted behavioral advertising for children, and
        any ads displayed are configured to remain family-safe and
        non-personalized where required by law or Google Play policies. No
        personal information is required to browse or use the site.
      </p>
      <p>
        All submission fields are optional. If a child under 13 wishes to submit
        an app publishing request, we encourage them to do so with a parent or
        legal guardian, and we only collect information voluntarily provided
        with appropriate consent where required by applicable law.
      </p>
      <p>
        If you are a parent or guardian and would like to review, update, or
        request deletion of any information submitted by your child, please
        contact us and we will take prompt action.
      </p>

      <h2>9. Your Privacy Rights</h2>
      <p>Depending on applicable laws, you may have the right to:</p>
      <ul>
        <li>Request access to your personal information.</li>
        <li>Request correction of inaccurate information.</li>
        <li>Request deletion of your personal information.</li>
        <li>Withdraw consent where processing is based on consent.</li>
        <li>Ask questions about how your information is used.</li>
      </ul>
      <p>To exercise these rights, contact us using the details below.</p>

      <h2>10. Changes to This Privacy Policy</h2>
      <p>
        We may update this Privacy Policy from time to time to reflect changes
        in our application, services or legal requirements.
      </p>
      <p>
        Any updates will be published on this page along with the revised
        effective date.
      </p>
      <p>We encourage users to review this page periodically.</p>

      <h2>11. Contact Us</h2>
      <p>
        If you have questions, concerns or requests regarding this Privacy
        Policy or the handling of your personal information, please contact us:
      </p>
      <div className="details-box">
        <strong>Pixel App Builder</strong>
        <br />
        Pixel &amp; Potential
        <br />
        Email:{" "}
        <a href="mailto:damayati.crest@gmail.com">damayati.crest@gmail.com</a>
        <br />
        Website:{" "}
        <a
          href="https://pixel-app-builder.damayanticrest.online/"
          target="_blank"
          rel="noreferrer"
        >
          https://pixel-app-builder.damayanticrest.online/
        </a>
        <br />
        Powered by Pixel &amp; Potential
      </div>
    </section>
  );
}

function DeleteAccount() {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");

  function handleDeleteClick(e) {
    e.preventDefault();
    const subject = "Account & Data Deletion Request - Pixel App Builder";
    const body = [
      "Hello Damayanti Technologies / Pixel App Builder Team,",
      "",
      "I would like to request the permanent deletion of my account and all personal information/submissions associated with Pixel App Builder.",
      "",
      `Full Name: ${name || "[Your Name]"}`,
      `Registered / Submitted Email: ${email || "[Your Email Address]"}`,
      `Reason / Notes: ${reason || "Please delete my stored details and app submission records."}`,
      "",
      "Thank you.",
    ].join("\n");

    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <section className="panel">
      <h1>Delete Account</h1>
      <p>
        You can request permanent deletion of your Pixel App Builder account and
        all submitted personal information, contact details, and website/app
        requests.
      </p>

      <div className="details-box">
        <strong>What will be deleted:</strong>
        <ul>
          <li>Your contact information (name, email address, phone number)</li>
          <li>Submitted website URLs and app publishing request details</li>
          <li>Any associated correspondence records, subject to legal obligations</li>
        </ul>
      </div>

      <form noValidate onSubmit={handleDeleteClick}>
        <Field
          label="Full Name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter your name"
        />
        <Field
          label="Email Address"
          name="email"
          type="text"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <label>
          Additional Details
          <textarea
            name="reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional notes about your deletion request..."
          />
        </label>
        <button type="submit">Delete Account</button>
      </form>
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
        {route === "publish" || route === "custom" ? (
          <PublishApp />
        ) : route === "privacy" || route === "privacy-policy" ? (
          <PrivacyPolicy />
        ) : route === "delete-account" || route === "delete" ? (
          <DeleteAccount />
        ) : (
          <Home />
        )}
      </main>
      <footer>
        <Brand />
        <div className="footer-links">
          <a href="#privacy">Privacy Policy</a>
          <a href="#delete-account">Delete Account</a>
          <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          <span>Damayanti Technologies</span>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
