import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { User } from "firebase/auth";
import {
  attestations,
  privacyPrompts,
  listingLimits,
  countChars,
  policyDraft,
  draftSchema,
  playDocs,
  type Draft,
  type PublishingView,
  type Slot,
} from "@appdock/contracts/publishing";
import { customerRequest } from "./service";
import { ArtifactDownload } from "./Builds";
import { PublishingGuide } from "../site/PublishingGuide";

const sections = {
  overview: "Publishing overview",
  listing: "Store listing",
  assets: "Store assets",
  privacy: "Privacy and Data safety",
  checklist: "Publishing checklist",
  downloads: "AAB downloads",
  guide: "Publishing guide",
};
const listingFields = {
  title: "App title",
  short: "Short description",
  full: "Full description",
  category: "Play category",
  email: "Contact email",
  website: "Website URL",
  policyUrl: "Public privacy policy URL",
  support: "Support information",
};
function message(e: unknown) {
  return e instanceof Error ? e.message : "Request failed. Try again.";
}
function AssetPreview({
  user,
  path,
  slot,
  assetKey,
}: {
  user: User;
  path: string;
  slot: Slot;
  assetKey: string;
}) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true,
      objectUrl = "";
    setUrl("");
    setError("");
    (async () => {
      const token = await user.getIdToken();
      const r = await fetch(path, {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      if (!r.ok) throw Error("Preview unavailable");
      objectUrl = URL.createObjectURL(await r.blob());
      if (active) setUrl(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    })().catch((e) => {
      if (active) setError(message(e));
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user, path, assetKey]);
  return url ? (
    <figure>
      <img src={url} alt={slot + " preview"} />
      <figcaption>
        <a href={url} download={slot}>
          Download image
        </a>
      </figcaption>
    </figure>
  ) : (
    <span>{error || "Loading image…"}</span>
  );
}
export function Publishing({
  user,
  id,
  section,
}: {
  user: User;
  id: string;
  section: string;
}) {
  const path = `publishing/${id}` as const,
    base = "/dashboard/applications/" + id + "/publishing";
  const [view, setView] = useState<PublishingView | null>(null),
    [draft, setDraft] = useState<Draft | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [published, setPublished] = useState(false);
  const load = () => customerRequest<PublishingView>(user, path);
  function accept(v: PublishingView) {
    setView(v);
    setDraft(v.draft);
    setPublished(false);
  }
  useEffect(() => {
    let active = true;
    load()
      .then((v) => {
        if (active) accept(v);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [id, user]);
  async function update(work: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      accept(await load());
      setNotice(success);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const reload = () => update(async () => {}, "Loaded saved preparation.");
  if (!draft || !view)
    return (
      <div role="status">
        {error || "Loading publishing preparation…"}{" "}
        {error && <button onClick={reload}>Retry</button>}
      </div>
    );
  const dirty = JSON.stringify(view.draft) !== JSON.stringify(draft);
  function field<K extends keyof Draft>(k: K, value: Draft[K]) {
    setDraft((d) => d && { ...d, [k]: value });
    setNotice("");
  }
  const save = () =>
    update(async () => {
      const valid = draftSchema.safeParse(draft);
      if (!valid.success)
        throw Error(
          valid.error.issues
            .map((i) => i.path.join(".") + " — " + i.message)
            .join(" "),
        );
      await customerRequest(user, path, "PUT", {
        revision: view.revision,
        draft: valid.data,
      });
    }, "Saved to your account.");
  const assetPath = (s: Slot) => "/api/customer/" + path + "/assets/" + s;
  const mutateAsset = (slot: Slot, file?: File) =>
    update(
      async () => {
        const headers: Record<string, string> = {
          Authorization: "Bearer " + (await user.getIdToken()),
          "If-Match": String(view.revision),
        };
        if (file)
          headers["Content-Type"] = file.type || "application/octet-stream";
        const response = await fetch(assetPath(slot), {
          method: file ? "PUT" : "DELETE",
          headers,
          body: file,
          cache: "no-store",
        });
        if (!response.ok)
          throw Error(
            (await response.json()).error?.message || "Image change failed.",
          );
      },
      file ? "Image saved." : "Image removed.",
    );
  const decision = (action: "review" | "published") =>
    update(
      () =>
        customerRequest(user, `${path}/decision`, "POST", {
          revision: view.revision,
          buildId: view.release.aab?.id,
          action,
        }),
      action === "review"
        ? "Review recorded."
        : "Publication confirmation recorded.",
    );
  const complete = view.requirements.filter((x) => x.done).length;
  const slots: Slot[] = ["icon", "feature"];
  for (const kind of ["phone", "tablet7", "tablet10"] as const) {
    const group = Array.from(
      { length: 8 },
      (_, i) => (kind + "-" + (i + 1)) as Slot,
    );
    const first = group.find((slot) => !view.assets[slot]);
    slots.push(...group.filter((slot) => view.assets[slot] || slot === first));
  }
  const preview = (slot: Slot) =>
    view.assets[slot] && (
      <AssetPreview
        key={slot}
        slot={slot}
        user={user}
        path={assetPath(slot)}
        assetKey={view.assets[slot]!.key}
      />
    );
  return (
    <div className="pub-form">
      <Link to={"/dashboard/applications/" + id}>{view.name}</Link>
      <p>
        {view.packageId} · {view.status}
      </p>
      <nav aria-label="Publishing preparation" className="pub-tabs">
        {Object.entries(sections).map(([key, title]) => (
          <Link
            key={key}
            aria-current={key === section ? "page" : undefined}
            to={base + (key === "overview" ? "" : "/" + key)}
          >
            {title}
          </Link>
        ))}
      </nav>
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={reload} disabled={busy}>
            Reload saved version
          </button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <fieldset disabled={busy}>
        {section === "overview" && (
          <section className="customer-card">
            <h2>Release readiness</h2>
            {(["apk", "aab"] as const).map((kind) => {
              const build = view.release[kind];
              return (
                <p key={kind}>
                  <strong>{kind.toUpperCase()}</strong>{" "}
                  {build
                    ? "Version " +
                      build.version +
                      " · Build " +
                      build.status +
                      " · QA " +
                      build.qa
                    : "No build yet"}
                </p>
              );
            })}
            <p>
              {complete} of {view.requirements.length} preparation tasks
              complete.
            </p>
            <progress value={complete} max={view.requirements.length} />
            <ul>
              {[...view.release.issues, ...view.release.warnings].map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <Link to={base + "/checklist"}>Review remaining tasks</Link>
            {view.status === "Ready for Review" && (
              <button disabled={dirty} onClick={() => decision("review")}>
                Confirm release review
              </button>
            )}
            {view.status === "Ready for Publishing" && (
              <>
                <label className="manual-check">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                  />
                  I verified that this version is published in my Play Console.
                </label>
                <button
                  disabled={!published || dirty}
                  onClick={() => decision("published")}
                >
                  Record publication
                </button>
              </>
            )}
            {view.confirmed && (
              <p>
                Customer confirmed version {view.confirmed.version} on{" "}
                {new Date(view.confirmed.at).toLocaleDateString()}.
              </p>
            )}
          </section>
        )}
        {section === "listing" && (
          <>
            <section className="customer-card">
              <h2>Store listing</h2>
              {(
                Object.keys(listingFields) as (keyof typeof listingFields)[]
              ).map((k) => (
                <label key={k}>
                  {listingFields[k]}
                  {["full", "short", "support"].includes(k) ? (
                    <textarea
                      value={draft[k]}
                      onChange={(e) => field(k, e.target.value)}
                    />
                  ) : (
                    <input
                      value={draft[k]}
                      onChange={(e) => field(k, e.target.value)}
                    />
                  )}
                  {k in listingLimits && (
                    <small>
                      {countChars(draft[k])} /{" "}
                      {listingLimits[k as keyof typeof listingLimits]}{" "}
                      characters
                    </small>
                  )}
                </label>
              ))}
            </section>
            <section className="customer-card">
              <h2>AppDock store listing preview</h2>
              {preview("icon")}
              <h3>{draft.title || "App title"}</h3>
              <strong>{draft.short}</strong>
              <p>{draft.category}</p>
              {preview("feature")}
              <p style={{ whiteSpace: "pre-wrap" }}>{draft.full}</p>
              {slots.filter((s) => s.includes("-")).map(preview)}
            </section>
          </>
        )}
        {section === "assets" && (
          <section className="customer-card">
            <h2>Store assets</h2>
            <p>
              Use a 512 × 512 RGBA PNG icon (up to 1 MiB) and a 1024 × 500
              feature graphic. For other images use RGB PNG or JPEG, up to 8
              MiB. Screenshots must have sides of 320–3840 pixels and a ratio of
              2.3 or less. Add at least two screenshots overall.{" "}
              <a href={playDocs.assets}>Play asset requirements</a>
            </p>
            <label>
              Tablet screenshots
              <select
                value={draft.tablet}
                onChange={(e) =>
                  field("tablet", e.target.value as Draft["tablet"])
                }
              >
                <option value="undecided">Choose applicability</option>
                <option value="required7">7-inch screenshots required</option>
                <option value="required10">10-inch screenshots required</option>
                <option value="required">Both tablet sizes required</option>
                <option value="unneeded">Reviewed and inapplicable</option>
              </select>
            </label>
            {dirty && <p>Save preparation before changing an image.</p>}
            {slots.map((slot) => (
              <section key={slot}>
                <h3>
                  {slot
                    .replace("tablet7", "7-inch tablet")
                    .replace("tablet10", "10-inch tablet")
                    .replace("feature", "Feature graphic")
                    .replace("icon", "Store icon")
                    .replace(/-(\d+)$/, " screenshot $1")}
                </h3>
                {preview(slot)}
                {view.assets[slot] && (
                  <p>
                    {view.assets[slot]!.width} × {view.assets[slot]!.height} px{" "}
                    <button disabled={dirty} onClick={() => mutateAsset(slot)}>
                      Remove image
                    </button>
                  </p>
                )}
                <label>
                  {view.assets[slot] ? "Replace" : "Upload"} {slot}
                  <input
                    disabled={dirty}
                    type="file"
                    accept={
                      slot === "icon" ? "image/png" : "image/png,image/jpeg"
                    }
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void mutateAsset(slot, f);
                    }}
                  />
                </label>
              </section>
            ))}
          </section>
        )}
        {section === "privacy" && (
          <section className="customer-card">
            <h2>Privacy and Data safety</h2>
            <p>
              Describe the actual behavior of your website and its SDKs. Review
              the draft, publish your final policy and complete the official
              form in Play Console.{" "}
              <a href={playDocs.safety}>Data safety guidance</a>
            </p>
            {(Object.keys(privacyPrompts) as (keyof Draft["privacy"])[]).map(
              (k) => (
                <label key={k}>
                  {privacyPrompts[k][0]}
                  <small>{privacyPrompts[k][1]}</small>
                  <textarea
                    value={draft.privacy[k]}
                    onChange={(e) =>
                      field("privacy", {
                        ...draft.privacy,
                        [k]: e.target.value,
                      })
                    }
                  />
                </label>
              ),
            )}
            <h3>Policy draft</h3>
            <pre>{policyDraft(draft)}</pre>
            <a
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(policyDraft(draft))
              }
              download="privacy-policy-draft.txt"
            >
              Download policy draft
            </a>
          </section>
        )}
        {section === "checklist" && (
          <section className="customer-card">
            <h2>Publishing checklist</h2>
            <p>
              Saved progress · {complete} / {view.requirements.length}
            </p>
            {view.requirements
              .filter(
                (x) =>
                  x.source !== "Customer confirmation" ||
                  x.label === "Tablet requirements reviewed",
              )
              .map((x) => (
                <p key={x.label}>
                  <strong>
                    {x.done ? "Complete" : "Pending"} · {x.label}
                  </strong>
                  <br />
                  {x.source}. {x.hint}
                </p>
              ))}
            {(Object.keys(attestations) as (keyof Draft["manual"])[]).map(
              (k) => (
                <label className="manual-check" key={k}>
                  <input
                    type="checkbox"
                    checked={draft.manual[k]}
                    onChange={(e) =>
                      field("manual", {
                        ...draft.manual,
                        [k]: e.target.checked,
                      })
                    }
                  />
                  <span>
                    {attestations[k][0]}
                    <br />
                    <small>{attestations[k][1]}</small>
                  </span>
                </label>
              ),
            )}
            <label>
              Reviewer access
              <select
                value={draft.access}
                onChange={(e) =>
                  field("access", e.target.value as Draft["access"])
                }
              >
                <option value="undecided">Choose access</option>
                <option value="open">All areas are open</option>
                <option value="restricted">Some areas require access</option>
              </select>
            </label>
            <label>
              Access instructions (enter credentials only in Play Console)
              <textarea
                value={draft.accessNotes}
                onChange={(e) => field("accessNotes", e.target.value)}
              />
            </label>
            <label>
              Play Console application reference
              <input
                value={draft.consoleRef}
                onChange={(e) => field("consoleRef", e.target.value)}
              />
            </label>
            <label>
              Publishing notes
              <textarea
                value={draft.notes}
                onChange={(e) => field("notes", e.target.value)}
              />
            </label>
          </section>
        )}
        {section === "downloads" && (
          <section className="customer-card">
            <h2>Release files</h2>
            <p>
              An APK installs directly on Android for testing. An AAB is the
              bundle you upload to Google Play, which creates optimized
              downloads for each device.
            </p>
            {(["apk", "aab"] as const).map((t) => {
              const b = view.release[t];
              return (
                <div key={t}>
                  <h3>Latest {t.toUpperCase()}</h3>
                  {b ? (
                    <>
                      <p>
                        {b.packageId} · Version {b.version} · Build {b.status} ·
                        QA {b.qa}
                      </p>
                      <Link to={"/dashboard/builds/" + b.id}>
                        Build details and quality report
                      </Link>
                      {t === "aab" && b.downloadable && (
                        <ArtifactDownload user={user} id={b.id} type="aab" />
                      )}
                    </>
                  ) : (
                    <p>No {t.toUpperCase()} available.</p>
                  )}
                </div>
              );
            })}
            <ul>
              {view.release.issues.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <Link to={"/dashboard/applications/" + id}>
              Open build configuration
            </Link>
          </section>
        )}
        {section === "guide" && (
          <section className="customer-card">
            <PublishingGuide />
          </section>
        )}
        {dirty && (
          <button className="customer-primary" onClick={save}>
            Save preparation
          </button>
        )}
      </fieldset>
    </div>
  );
}
