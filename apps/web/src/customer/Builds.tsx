import {
  checks,
  type CheckId,
  type QualityReport,
} from "@appdock/contracts/quality";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import type { ReleaseDetails } from "@appdock/contracts";
import { Link, useNavigate } from "react-router-dom";
import { Download, Package } from "lucide-react";
import { Button, ErrorState } from "../components/ui";
import { customerRequest } from "./service";

export const building = (s: string) =>
  ["queued", "preparing", "building", "signing"].includes(s);
export function Generate({
  user,
  id,
  disabled = false,
}: {
  user: User;
  id: string;
  disabled?: boolean;
}) {
  const navigate = useNavigate(),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function request(type: "apk" | "aab") {
    setPending(true);
    setError("");
    try {
      const b = await customerRequest<{ id: string }>(user, "builds", "POST", {
        applicationId: id,
        type,
      });
      navigate("/dashboard/builds/" + b.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to request build.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div>
      <div className="customer-actions">
        {(["apk", "aab"] as const).map((t) => (
          <Button
            key={t}
            disabled={disabled || pending}
            onClick={() => request(t)}
          >
            <Package size={15} /> Generate {t.toUpperCase()}
          </Button>
        ))}
      </div>
      {pending && <p role="status">Requesting build…</p>}
      {error && <ErrorState>{error}</ErrorState>}
    </div>
  );
}
export function ArtifactDownload({
  user,
  id,
  type,
}: {
  user: User;
  id: string;
  type: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const response = await fetch(
              "/api/customer/builds/" + id + "/download",
              {
                headers: {
                  Authorization: "Bearer " + (await user.getIdToken()),
                },
                cache: "no-store",
              },
            );
            if (!response.ok) throw Error();
            const url = URL.createObjectURL(await response.blob());
            const a = document.createElement("a");
            a.href = url;
            a.download = "appdock-" + id + "." + type;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
          } catch {
            setError(
              "Download unavailable. Refresh the build details to check its expiry.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <Download size={15} />{" "}
        {busy ? "Downloading…" : "Download " + type.toUpperCase()}
      </Button>
      {error && <ErrorState>{error}</ErrorState>}
    </>
  );
}
function QualityPanel({
  quality,
  canRetest,
  onRetest,
  busy,
}: {
  quality: QualityReport;
  canRetest: boolean;
  onRetest: () => void;
  busy: boolean;
}) {
  const active = ["Queued", "Testing"].includes(quality.status);
  const ids = Object.keys(checks) as CheckId[];
  return (
    <section className="quality-panel" aria-labelledby="quality-title">
      <div className="customer-row">
        <h3 id="quality-title">Quality report</h3>
        <strong
          className="quality-status"
          data-outcome={quality.status}
          aria-live="polite"
        >
          {quality.status}
        </strong>
      </div>
      {quality.testedAt && (
        <p>Tested {new Date(quality.testedAt).toLocaleString()}</p>
      )}
      {quality.preflight && (
        <p>Website check before compilation · {quality.preflight}</p>
      )}
      {quality.deviceReview && (
        <p>
          Device review {quality.deviceReview.evidenceId} ·{" "}
          {new Date(quality.deviceReview.testedAt).toLocaleString()} ·{" "}
          {quality.deviceReview.devices
            .map((d) => `API ${d.api}, ${d.widthDp} dp`)
            .join(" / ")}
        </p>
      )}
      {quality.reason && <p>{quality.reason}</p>}
      {active && (
        <p role="status">The report will update when the worker finishes.</p>
      )}
      {quality.testedAt && (
        <>
          <p>
            {quality.status === "Passed"
              ? "All required checks passed."
              : "Review failed, warning and untested checks before publishing."}
          </p>
          {[...new Set(Object.values(checks).map((c) => c[0]))].map((group) => {
            const groupIds = ids.filter((id) => checks[id][0] === group);
            const outcomes = groupIds.map(
              (id) => quality.results[id] ?? "Not Tested",
            );
            const counts = ["Failed", "Warning", "Not Tested", "Passed"]
              .map((o) => ({ o, n: outcomes.filter((v) => v === o).length }))
              .filter((x) => x.n);
            return (
              <details
                key={group}
                open={outcomes.includes("Failed") || undefined}
              >
                <summary>
                  {group}{" "}
                  <small>
                    {counts
                      .map(({ o, n }) => n + " " + o.toLowerCase())
                      .join(" · ")}
                  </small>
                </summary>
                <ul>
                  {groupIds.map((id) => (
                    <li key={id}>
                      <strong>{checks[id][1]}</strong>
                      <span
                        className="quality-status"
                        data-outcome={quality.results[id] ?? "Not Tested"}
                      >
                        {quality.results[id] ?? "Not Tested"}
                      </span>
                      {quality.results[id] !== "Passed" && (
                        <p>{checks[id][2]}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </>
      )}
      {canRetest && !active && (
        <Button disabled={busy} onClick={onRetest}>
          {quality.testedAt ? "Retest this build" : "Test this build"}
        </Button>
      )}
    </section>
  );
}
export function BuildDetails({ id, user }: { id: string; user: User }) {
  const [data, setData] = useState<ReleaseDetails | null>(null),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    setData(null);
    setError("");
    async function load() {
      try {
        const d = await customerRequest<ReleaseDetails>(
          user,
          ("builds/" + id) as `builds/${string}`,
        );
        if (live) {
          setData(d);
          setError("");
          if (
            building(d.status) ||
            ["Queued", "Testing"].includes(d.quality?.status ?? "Not Started")
          )
            timer = setTimeout(load, 2500);
        }
      } catch (e) {
        if (live)
          setError(e instanceof Error ? e.message : "Build unavailable.");
      }
    }
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [user, id, attempt]);
  return (
    <section className="customer-card">
      {error && (
        <>
          <ErrorState>{error}</ErrorState>
          <Button onClick={() => retry((n) => n + 1)}>Refresh details</Button>
        </>
      )}
      {!data && !error && <p role="status">Loading build…</p>}
      {data && (
        <>
          <span className="project-state">{data.status}</span>
          <h2>{data.applicationName}</h2>
          <p>
            {data.type.toUpperCase()} release · Version code {data.version}
          </p>
          <dl className="release-facts">
            {[
              ["Build ID", id],
              ["Requested", new Date(data.createdAt).toLocaleString()],
              [
                "Finished",
                data.completedAt && new Date(data.completedAt).toLocaleString(),
              ],
              [
                "Size",
                data.size && Intl.NumberFormat().format(data.size) + " bytes",
              ],
              ["SHA-256", data.sha256],
              [
                "Download expires",
                data.expiresAt && new Date(data.expiresAt).toLocaleString(),
              ],
            ].map(([k, v]) =>
              v ? (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <QualityPanel
            quality={
              data.quality ?? {
                status: "Not Started",
                testedAt: null,
                results: {},
              }
            }
            canRetest={data.downloadable}
            busy={busy}
            onRetest={async () => {
              setBusy(true);
              try {
                await customerRequest(user, `builds/${id}/qa`, "POST", {});
                retry((n) => n + 1);
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : "Could not queue quality tests.",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
          <h3>Build log</h3>
          <ol className="release-log">
            {data.logs.map((l, i) => (
              <li key={i}>
                <time>{new Date(l.at).toLocaleTimeString()}</time> {l.message}
              </li>
            ))}
          </ol>
          {data.error && <ErrorState>{data.error}</ErrorState>}
          <div className="customer-actions">
            {data.downloadable && (
              <ArtifactDownload user={user} id={id} type={data.type} />
            )}
            {building(data.status) && (
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await customerRequest(
                      user,
                      `builds/${id}/cancel`,
                      "POST",
                      {},
                    );
                    retry((n) => n + 1);
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Cancellation failed.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Cancel build
              </Button>
            )}
            <Link to={"/dashboard/applications/" + data.applicationId}>
              Application details
            </Link>
            <Link to="/dashboard/history">Build history</Link>
          </div>
        </>
      )}
    </section>
  );
}
