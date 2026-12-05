import { Generate } from "../Builds";
import { useState, useEffect, useRef } from "react";
import type { User } from "firebase/auth";
import { Link, useBlocker, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Save,
  Globe2,
  Trash2,
} from "lucide-react";
import {
  defaultConfig,
  websiteSchema,
  detailsSchema,
  draftSchema,
  configSchema,
  type Configuration,
  type SavedProject,
  type WebsiteInfo,
  type AssetSlot,
} from "@appdock/contracts/settings";
import { Button, Input, ErrorState } from "../../components/ui";
import { customerRequest } from "../service";
import { Appearance, Details, Navigation, Upload } from "./Fields";
import { Preview, useImage } from "./Preview";
import "./editor.css";

const steps = [
  "Website",
  "App details",
  "Appearance",
  "Navigation",
  "Preview",
  "Save",
];
const headings = [
  "Website information",
  "Application details",
  "App appearance",
  "Navigation and WebView",
  "Review your preview",
  "Save configuration",
];
function Form({
  user,
  project,
  view,
}: {
  user: User;
  project: SavedProject;
  view: boolean;
}) {
  const navigate = useNavigate(),
    location = useLocation(),
    path = `applications/${project.id}` as const;
  const [c, setC] = useState(project.config),
    [step, setStep] = useState(0),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [deleting, setDeleting] = useState(false);
  const [assets, setAssets] = useState({ icon: "keep", splash: "keep" }),
    [info, setInfo] = useState<WebsiteInfo | null>(null),
    [tab, setTab] = useState<"splash" | "website">("splash");
  const leaving = useRef(false),
    blocker = useBlocker(() => dirty && !leaving.current);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  const oldIcon = useImage(
      user,
      project.id,
      "icon",
      project.hasIcon,
      project.revision,
    ),
    oldSplash = useImage(
      user,
      project.id,
      "splash",
      project.hasSplash,
      project.revision,
    );
  function image(slot: AssetSlot) {
    return assets[slot] === "keep"
      ? slot === "icon"
        ? oldIcon
        : oldSplash
      : assets[slot] === "remove"
        ? ""
        : assets[slot];
  }
  function edit(patch: Partial<Configuration>) {
    setC((old) => ({ ...old, ...patch }));
    setDirty(true);
    setError("");
    if ("websiteUrl" in patch) setInfo(null);
  }
  function changeStep(n: number) {
    setStep(n);
    setError("");
    if (n === 2) setTab("splash");
    if (n === 3) setTab("website");
  }
  function next() {
    if (step === 0) {
      const r = websiteSchema.safeParse(c.websiteUrl);
      if (!r.success) {
        setError(r.error.issues[0].message);
        return;
      }
      if (c.websiteUrl !== r.data) {
        setC((old) => ({ ...old, websiteUrl: r.data }));
        setDirty(true);
      }
    }
    if (step === 1) {
      const r = detailsSchema.safeParse(c);
      if (!r.success) {
        setError(r.error.issues[0].message);
        return;
      }
      edit(r.data);
    }
    changeStep(step + 1);
  }
  async function save(draft: boolean) {
    const parsed = (draft ? draftSchema : configSchema).safeParse(c);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const saved = await customerRequest<SavedProject>(user, path, "PUT", {
        revision: project.revision,
        status: draft ? "Draft" : "Configuration Saved",
        config: parsed.data,
        assets,
      });
      leaving.current = true;
      setDirty(false);
      navigate("/dashboard/applications/" + saved.id, {
        replace: true,
        state: { notice: draft ? "Draft saved." : "Configuration saved." },
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save the application.",
      );
    } finally {
      setBusy(false);
    }
  }
  const preview = (
    <Preview
      config={c}
      icon={image("icon")}
      splash={image("splash")}
      info={info}
      tab={tab}
      onTab={setTab}
    />
  );
  if (view)
    return (
      <div className="studio-layout">
        <section className="editor-card project-detail">
          {location.state?.notice && (
            <p className="save-notice" role="status">
              {location.state.notice}
            </p>
          )}
          <span className="project-state">{project.status}</span>
          <h2>{c.name || "Untitled draft"}</h2>
          <dl>
            {[
              ["Website", c.websiteUrl],
              ["Package identifier", c.packageId || "Pending"],
              ["Category", c.category],
              ["Description", c.description || "—"],
              ["External links", c.webView.externalLinks],
              ["Theme", c.theme.primary],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="field-note">
            Save a complete HTTPS configuration to request a signed Android
            release.
          </p>
          <div className="editor-actions">
            <Link
              to={"/dashboard/applications/" + project.id + "/edit"}
              className="customer-primary"
            >
              {project.status === "Draft"
                ? "Continue setup"
                : "Edit configuration"}{" "}
              <ArrowRight size={16} />
            </Link>
            <Link to={"/dashboard/applications/" + project.id + "/publishing"}>
              Publishing overview
            </Link>
            <Link to="/dashboard/applications">My Applications</Link>
          </div>
          {project.status === "Configuration Saved" && (
            <Generate user={user} id={project.id} />
          )}
          <hr />
          {deleting ? (
            <div>
              <p>
                Delete this application and its uploaded artwork? This cannot be
                undone.
              </p>
              <div className="editor-actions">
                <Button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await customerRequest(user, path, "DELETE", {
                        revision: project.revision,
                      });
                      navigate("/dashboard/applications", {
                        replace: true,
                        state: { notice: "Application deleted." },
                      });
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Could not delete. Retry to finish cleanup.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Confirm deletion
                </Button>
                <Button disabled={busy} onClick={() => setDeleting(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => setDeleting(true)}>
              <Trash2 size={14} />
              Delete application
            </Button>
          )}
          {error && <ErrorState>{error}</ErrorState>}
        </section>
        {preview}
      </div>
    );
  return (
    <>
      <ol className="editor-steps" aria-label="Configuration progress">
        {steps.map((s, i) => (
          <li
            aria-current={step === i ? "step" : undefined}
            key={s}
            className={i < step ? "complete" : ""}
          >
            <span>{i < step ? <Check size={12} /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className="studio-layout">
        <section className="editor-card">
          <div className="editor-heading">
            <p className="kicker">Step {step + 1} of 6</p>
            <h2>{headings[step]}</h2>
          </div>
          <fieldset disabled={busy} className="editor-fields">
            {step === 0 && (
              <>
                <label>
                  Website URL
                  <Input
                    type="url"
                    value={c.websiteUrl}
                    placeholder="https://example.com"
                    onChange={(e) => edit({ websiteUrl: e.target.value })}
                  />
                  <small>
                    Enter a public HTTP or HTTPS address for a website you
                    manage.
                  </small>
                </label>
                <Button
                  onClick={async () => {
                    const r = websiteSchema.safeParse(c.websiteUrl);
                    if (!r.success) {
                      setError(r.error.issues[0].message);
                      return;
                    }
                    setBusy(true);
                    setError("");
                    try {
                      setInfo(
                        await customerRequest<WebsiteInfo>(
                          user,
                          "applications/inspect",
                          "POST",
                          { url: r.data },
                        ),
                      );
                      setTab("website");
                    } catch (e) {
                      setInfo(null);
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Could not inspect website.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Globe2 size={15} /> Inspect website
                </Button>
                {info && (
                  <div className="site-result">
                    <strong>
                      {info.available
                        ? "Website responded"
                        : "Website unavailable"}
                    </strong>
                    <p>{info.title}</p>
                    <p>{info.description}</p>
                    {info.favicon && <small>Favicon found</small>}
                  </div>
                )}
                <p className="field-note">
                  Inspection is optional. A successful response does not verify
                  Android compatibility.
                </p>
              </>
            )}
            {step === 1 && <Details c={c} edit={edit} />}
            {step === 2 && (
              <>
                {(["icon", "splash"] as const).map((slot) => (
                  <Upload
                    key={slot}
                    slot={slot}
                    exists={!!image(slot)}
                    onBusy={setBusy}
                    onChange={(value) => {
                      setAssets((old) => ({ ...old, [slot]: value }));
                      setDirty(true);
                      setError("");
                    }}
                  />
                ))}
                <Appearance c={c} edit={edit} />
              </>
            )}
            {step === 3 && <Navigation c={c} edit={edit} />}
            {step === 4 && (
              <>
                <p>
                  Switch between Splash and Website to review the app frame,
                  artwork, and colors. Android behavior will be tested with a
                  future build.
                </p>
                <p className="field-note">
                  {c.name} · {c.packageId}
                </p>
              </>
            )}
            {step === 5 && (
              <>
                <p>
                  Save these settings to My Applications. You can reopen this
                  project to make changes.
                </p>
                <dl>
                  <dt>Application</dt>
                  <dd>{c.name}</dd>
                  <dt>Website</dt>
                  <dd>{c.websiteUrl}</dd>
                  <dt>Package identifier</dt>
                  <dd>{c.packageId}</dd>
                </dl>
                <p className="field-note">
                  Save a complete HTTPS configuration to request a signed
                  Android release.
                </p>
              </>
            )}
          </fieldset>
          {error && <ErrorState>{error}</ErrorState>}
          {busy && <p role="status">Working…</p>}
          <div className="editor-actions">
            {step > 0 && (
              <Button disabled={busy} onClick={() => changeStep(step - 1)}>
                <ArrowLeft size={15} />
                Back
              </Button>
            )}
            <Button
              disabled={busy}
              className="customer-primary"
              onClick={() => (step === 5 ? void save(false) : next())}
            >
              {step === 5 ? "Save configuration" : "Continue"}
              <ArrowRight size={15} />
            </Button>
            <Button disabled={busy} onClick={() => save(true)}>
              <Save size={15} />
              Save draft
            </Button>
          </div>
        </section>
        {preview}
      </div>
      {blocker.state === "blocked" && (
        <div className="leave-shade">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="leave-title"
            className="editor-card"
          >
            <h2 id="leave-title">Leave without saving?</h2>
            <p>Your changes since the last save will be lost.</p>
            <div className="editor-actions">
              <Button autoFocus onClick={() => blocker.reset()}>
                Keep editing
              </Button>
              <Button onClick={() => blocker.proceed()}>Discard changes</Button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
export function Editor({
  user,
  id,
  view = false,
}: {
  user: User;
  id?: string;
  view?: boolean;
}) {
  const [project, setProject] = useState<SavedProject | null>(() =>
      id
        ? null
        : {
            id: crypto.randomUUID(),
            config: defaultConfig,
            revision: 0,
            status: "Draft",
            hasIcon: false,
            hasSplash: false,
          },
    ),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!id) return;
    let live = true;
    setError("");
    customerRequest<SavedProject>(user, `applications/${id}`)
      .then((p) => {
        if (live) setProject(p);
      })
      .catch((e) => {
        if (live)
          setError(e instanceof Error ? e.message : "Application unavailable.");
      });
    return () => {
      live = false;
    };
  }, [user, id, attempt]);
  if (error)
    return (
      <>
        <ErrorState>{error}</ErrorState>
        <Button onClick={() => retry((n) => n + 1)}>Retry</Button>{" "}
        <Link to="/dashboard/applications">My Applications</Link>
      </>
    );
  return project ? (
    <Form user={user} project={project} view={view} />
  ) : (
    <p role="status">Loading application…</p>
  );
}
