import { publicEdition } from "./PublishingGuide";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  Layers3,
} from "lucide-react";
import { Builder } from "./Builder";
import { Contact } from "./Contact";
import { features, plans, questions, steps } from "./content";

export function Home() {
  return (
    <>
      <section className="landing-hero" id="home" tabIndex={-1}>
        <div className="wrap hero-layout">
          <div className="intro">
            <span className="development">
              <i />
              In development
            </span>
            <h1>
              Your website.
              <br />
              <em>Now an app.</em>
            </h1>
            <p>
              Turn your existing website into a professional Android app,
              without writing a single line of code.
            </p>
            <div className="actions">
              <Link
                className="primary"
                to={publicEdition ? "/publishing-guide" : "/signup"}
              >
                {publicEdition ? "Try the listing preview" : "Create Your App"}{" "}
                <ArrowRight size={17} />
              </Link>
              <a className="secondary" href="#features">
                Explore Features <ArrowDown size={16} />
              </a>
            </div>
          </div>
          <Builder compact />
        </div>
      </section>
      <section className="band process" id="how-it-works" tabIndex={-1}>
        <div className="wrap">
          <p className="kicker">How it works</p>
          <h2>From URL to Android.</h2>
          <p className="lead">
            From website configuration to an Android release.
          </p>
          <ol className="steps">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <div className="step-top">
                  <span className="iconbox">
                    <Icon />
                  </span>
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="band wash" id="features" tabIndex={-1}>
        <div className="wrap">
          <p className="kicker">Features</p>
          <h2>Inside the roadmap.</h2>
          <div className="available">
            <Check size={17} />
            Available today{" "}
            <span>
              {publicEdition
                ? "Product guide and interactive "
                : "Product guide, customer configuration editor, and "}
              <Link to={publicEdition ? "/publishing-guide" : "/status"}>
                {publicEdition ? "store listing preview" : "system status"}
              </Link>
              .
            </span>
          </div>
          <h3 className="group-title">Configuration and build roadmap</h3>
          <div className="features-grid">
            {features.map(({ name, copy, icon: Icon }) => (
              <article key={name}>
                <Icon />
                <div>
                  <h3>{name}</h3>
                  <p>{copy}</p>
                  <small>
                    {[
                      "Website to Android app",
                      "APK generation",
                      "AAB generation",
                      "Google Play publishing guidance",
                    ].includes(name)
                      ? "Planned"
                      : "Available in the editor"}
                  </small>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="band" id="builder" tabIndex={-1}>
        <div className="wrap preview-layout">
          <div>
            <p className="kicker">Builder preview</p>
            <h2>
              A look inside
              <br />
              AppDock Studio.
            </h2>
            <p className="lead">
              See how a website, its brand settings, and an Android preview will
              fit together. This concept uses a sample travel journal.
            </p>
          </div>
          <Builder />
        </div>
      </section>
      <section className="band wash" id="pricing" tabIndex={-1}>
        <div className="wrap">
          <p className="kicker">Pricing</p>
          <h2>Planned options.</h2>
          <p className="lead">
            Pricing, plan details, and availability may change during
            development.
          </p>
          <div className="plans">
            {plans.map((plan) => (
              <article key={plan.name}>
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <strong>{plan.price}</strong>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="band" id="faq" tabIndex={-1}>
        <div className="wrap split">
          <div>
            <p className="kicker">FAQ</p>
            <h2>
              Your questions,
              <br />
              answered.
            </h2>
          </div>
          <div className="faq">
            {questions.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown size={17} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="band about" id="about" tabIndex={-1}>
        <div className="wrap split">
          <div>
            <p className="kicker">About AppDock</p>
            <h2>
              Turn Your Website
              <br />
              Into an App.
            </h2>
          </div>
          <div>
            <p>
              AppDock makes Android application creation more accessible by
              helping website owners bring their existing digital presence to
              mobile.
            </p>
            <p>
              AppDock is developed under <b>Pixel &amp; Potential</b>, the
              technology brand of Damayanti Technologies, a division of
              Damayanti Crest.
            </p>
          </div>
        </div>
      </section>
      <section className="band" id="contact" tabIndex={-1}>
        <div className="wrap">
          <Contact />
        </div>
      </section>
    </>
  );
}
export function Brand() {
  return (
    <Link to="/" aria-label="AppDock home" className="brand">
      <span className="mark">
        <Layers3 size={22} />
      </span>
      AppDock
    </Link>
  );
}
const footGroups = [
  [
    "Product",
    ["Features", "/#features"],
    ["How It Works", "/#how-it-works"],
    ["Pricing", "/#pricing"],
  ],
  [
    "Company",
    ["About", "/#about"],
    ["Contact", "/#contact"],
    ["Privacy Policy", "/privacy"],
    ["Terms and Conditions", "/terms"],
  ],
  [
    "Support",
    ["FAQ", "/#faq"],
    ["Publishing guide", "/publishing-guide"],
    ["System status", "/status"],
    ["Foundation workspace", "/workspace"],
  ],
] as const;
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <Brand />
            <p>
              A website-to-Android app platform
              <br />
              by Pixel &amp; Potential.
            </p>
          </div>
          {footGroups.map(([group, ...items]) => (
            <div key={group}>
              <strong>{group}</strong>
              {items
                .filter(
                  ([, url]) =>
                    !publicEdition || !["/workspace", "/status"].includes(url),
                )
                .map(([label, url]) => (
                  <Link to={url} key={url}>
                    {label}
                  </Link>
                ))}
            </div>
          ))}
        </div>
        <div className="foot-base">
          © {new Date().getFullYear()} AppDock
          <span>Powered by Pixel &amp; Potential</span>
        </div>
      </div>
    </footer>
  );
}
