import { ArtifactDownload, Generate, building } from "./Builds";
import { useEffect, useState } from "react";
import type { User as FirebaseUser } from "firebase/auth";
import type { CustomerActivity } from "@appdock/contracts";
import {
  Activity,
  ArrowRight,
  Box,
  CheckCircle2,
  Folder,
  FolderPlus,
} from "lucide-react";
import { ProjectIcon } from "./editor/Preview";
import { Link, useLocation } from "react-router-dom";
import { Button, ErrorState, Input } from "../components/ui";
import { customerRequest, formatDate } from "./service";
function Empty({ heading, text }: { heading: string; text: string }) {
  return (
    <div className="customer-empty">
      <div className="empty-icon">
        <Folder size={25} />
      </div>
      <h3>{heading}</h3>
      <p>{text}</p>
    </div>
  );
}
function Records({
  data,
  page,
  user,
}: {
  data: CustomerActivity;
  page: string;
  user: FirebaseUser;
}) {
  const { state } = useLocation();
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("");
  const { applications, builds } = data;
  if (page === "/dashboard/history")
    return builds.length ? (
      <div className="customer-card records">
        {builds.map((b) => (
          <article key={b.id}>
            <h3>{b.applicationName}</h3>
            <p>
              {b.type.toUpperCase()} · {b.status} · {formatDate(b.createdAt)}{" "}
              {b.managed && <> · QA {b.qaStatus ?? "Not Started"}</>}
            </p>
            <small>Build ID {b.id}</small>
            {b.managed && (
              <div className="customer-actions">
                <Link to={"/dashboard/builds/" + b.id}>Build details</Link>
                {b.downloadable && (
                  <ArtifactDownload user={user} id={b.id} type={b.type} />
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    ) : (
      <Empty
        heading="No builds yet"
        text="Build history will appear here when your applications have build records."
      />
    );
  if (page === "/dashboard/applications") {
    const visible = applications.filter(
      (a) =>
        (a.name + " " + a.websiteUrl)
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!filter || a.status === filter),
    );
    return (
      <>
        {state?.notice && <p role="status">{state.notice}</p>}
        <div className="customer-actions">
          <Link className="customer-primary" to="/dashboard/new">
            <FolderPlus size={16} /> Create New Application
          </Link>
        </div>
        {applications.length > 0 && (
          <div className="customer-filters">
            <label>
              Search applications
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label>
              Project status
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {[...new Set(applications.map((a) => a.status))].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {visible.length ? (
          <div className="customer-card records">
            {visible.map((a) => {
              const recentBuilds = builds
                .filter((b) => b.applicationId === a.id && b.managed)
                .slice(0, 3);
              return (
                <article key={a.id}>
                  <div>
                    <ProjectIcon user={user} id={a.id} exists={a.hasIcon} />
                    <h3>{a.name}</h3>
                    <p>{a.packageId}</p>
                    <p>{a.websiteUrl}</p>
                  </div>
                  <span className="project-state">{a.status}</span>
                  <small>
                    Created {formatDate(a.createdAt)} · Updated{" "}
                    {formatDate(a.updatedAt)}
                  </small>
                  <div className="customer-actions">
                    <Link to={"/dashboard/applications/" + a.id}>
                      View details
                    </Link>
                    <Link
                      to={"/dashboard/applications/" + a.id + "/publishing"}
                    >
                      Publishing overview
                    </Link>
                    <Link to={"/dashboard/applications/" + a.id + "/edit"}>
                      {a.status === "Draft"
                        ? "Continue setup"
                        : "Edit configuration"}
                    </Link>
                  </div>
                  {recentBuilds.length > 0 && (
                    <div>
                      <h4>Recent builds</h4>
                      <ul>
                        {recentBuilds.map((b) => (
                          <li key={b.id}>
                            <Link to={"/dashboard/builds/" + b.id}>
                              {b.type.toUpperCase()} · {b.status}
                            </Link>{" "}
                            · {formatDate(b.createdAt)} · QA{" "}
                            {b.qaStatus ?? "Not Started"}{" "}
                            {b.error && <span>{b.error}</span>}{" "}
                            {b.downloadable && (
                              <ArtifactDownload
                                user={user}
                                id={b.id}
                                type={b.type}
                              />
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {a.status === "Configuration Saved" && (
                    <Generate
                      user={user}
                      id={a.id}
                      disabled={recentBuilds.some((b) => building(b.status))}
                    />
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <Empty
            heading={
              applications.length
                ? "No matching applications"
                : "No applications yet"
            }
            text={
              applications.length
                ? "Try another name, URL, or status."
                : "Your projects will appear here once you create an application."
            }
          />
        )}
      </>
    );
  }
  const events = [
    ...applications.map((a) => ({
      id: "app" + a.id,
      label: a.name + " · Project updated",
      at: a.updatedAt,
    })),
    ...builds.map((b) => ({
      id: "build" + b.id,
      label: b.applicationName + " · " + b.type.toUpperCase() + " build",
      at: b.createdAt,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const recent = events.filter(
    (e) => Date.parse(e.at) >= Date.now() - 7 * 86400000,
  );
  const stats = [
    ["Total applications", applications.length, Folder],
    ["Active projects", applications.filter((a) => !a.archived).length, Box],
    [
      "Completed builds",
      builds.filter((b) => ["succeeded", "completed"].includes(b.status))
        .length,
      CheckCircle2,
    ],
    ["Activity this week", recent.length, Activity],
  ] as const;
  return (
    <>
      <div className="metrics">
        {stats.map(([title, count, Icon]) => (
          <div key={title}>
            <Icon size={19} />
            <strong>{count}</strong>
            <span>{title}</span>
          </div>
        ))}
      </div>
      <div className="customer-card">
        <div className="customer-row">
          <h2>Recent activity</h2>
          <Link to="/dashboard/applications">
            My Applications <ArrowRight size={14} />
          </Link>
        </div>
        {events.length ? (
          <ul>
            {events.slice(0, 5).map((e) => (
              <li key={e.id}>
                {e.label} · {formatDate(e.at)}
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            heading="Your workspace is ready"
            text="Project updates and build activity will appear here."
          />
        )}
      </div>
    </>
  );
}
export function ActivityPage({
  user,
  page,
}: {
  user: FirebaseUser;
  page: string;
}) {
  const [data, setData] = useState<CustomerActivity | null>(null),
    [error, setError] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setError(false);
    setData(null);
    let timer: ReturnType<typeof setTimeout>;
    function load() {
      customerRequest<CustomerActivity>(user, "activity")
        .then((d) => {
          if (current) {
            setData(d);
            if (
              d.builds.some(
                (b) =>
                  building(b.status) ||
                  ["Queued", "Testing"].includes(b.qaStatus ?? ""),
              )
            )
              timer = setTimeout(load, 3500);
          }
        })
        .catch(() => {
          if (current) setError(true);
        });
    }
    load();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [user, attempt, page]);
  if (error)
    return (
      <>
        <ErrorState>Could not load your activity.</ErrorState>
        <Button onClick={() => retry((n) => n + 1)}>Try again</Button>
      </>
    );
  return data ? (
    <Records data={data} page={page} user={user} />
  ) : (
    <p role="status">Loading your workspace…</p>
  );
}
