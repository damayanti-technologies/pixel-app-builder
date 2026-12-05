import { useEffect, useState } from "react";
import {
  AppWindow,
  ArrowLeft,
  Globe2,
  Signal,
  BatteryFull,
} from "lucide-react";
import type { User } from "firebase/auth";
import type {
  AssetSlot,
  Configuration,
  WebsiteInfo,
} from "@appdock/contracts/settings";
export function useImage(
  user: User,
  id: string,
  slot: AssetSlot,
  exists: boolean,
  revision: number,
) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let current = true,
      objectUrl = "";
    setImage("");
    if (exists)
      void (async () => {
        const token = await user.getIdToken();
        const response = await fetch(
          `/api/customer/applications/${id}/assets/${slot}`,
          { headers: { Authorization: "Bearer " + token }, cache: "no-store" },
        );
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (current) {
          objectUrl = URL.createObjectURL(blob);
          setImage(objectUrl);
        }
      })().catch(() => {
        if (current) setImage("unavailable");
      });
    return () => {
      current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user, id, slot, exists, revision]);
  return image;
}
export function ProjectIcon({
  user,
  id,
  exists,
}: {
  user: User;
  id: string;
  exists: boolean;
}) {
  const image = useImage(user, id, "icon", exists, 0);
  return image && image !== "unavailable" ? (
    <img className="project-icon" src={image} alt="Application icon" />
  ) : (
    <AppWindow className="project-icon" aria-label="Default application icon" />
  );
}
export function Preview({
  config: c,
  icon,
  splash,
  info,
  tab,
  onTab,
}: {
  config: Configuration;
  icon: string;
  splash: string;
  info: WebsiteInfo | null;
  tab: "splash" | "website";
  onTab: (t: "splash" | "website") => void;
}) {
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => setEmbedded(false), [c.websiteUrl, info]);
  const title = c.name || "Your application",
    art = splash && splash !== "unavailable" ? splash : icon;
  return (
    <section className="device-panel">
      <header>
        <span className="kicker">Browser preview</span>
        <div role="group" aria-label="Preview screen">
          {(["splash", "website"] as const).map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={tab === t}
              onClick={() => onTab(t)}
            >
              {t === "splash" ? "Splash" : "Website"}
            </button>
          ))}
        </div>
      </header>
      <div className="device" style={{ background: c.theme.background }}>
        {!c.webView.fullScreen && (
          <div
            className="device-status"
            style={{ background: c.theme.statusBar }}
          >
            <span>9:41</span>
            <span>
              <Signal size={12} />
              <BatteryFull size={14} />
            </span>
          </div>
        )}
        <div className="device-title" style={{ borderColor: c.theme.primary }}>
          {icon && icon !== "unavailable" ? (
            <img src={icon} alt="" />
          ) : (
            <AppWindow size={16} color={c.theme.primary} />
          )}
          <b>{title}</b>
        </div>
        {tab === "splash" ? (
          <div
            className={"device-splash align-" + c.splash.alignment}
            style={{ background: c.splash.background }}
          >
            {art && art !== "unavailable" ? (
              <img src={art} alt="Splash artwork" />
            ) : (
              <span style={{ background: c.theme.primary }}>
                <AppWindow size={34} />
              </span>
            )}
            {c.splash.showName && <b>{title}</b>}
          </div>
        ) : (
          <div className="device-web">
            {embedded && info?.embeddable ? (
              <iframe
                title="Sandboxed website preview"
                sandbox=""
                referrerPolicy="no-referrer"
                src={info.url}
              />
            ) : (
              <>
                <Globe2 color={c.theme.secondary} />
                <b>{info?.title || "Website preview"}</b>
                <small>{c.websiteUrl || "Enter a website URL"}</small>
                {info?.description && <p>{info.description}</p>}
                {info?.embeddable && (
                  <button type="button" onClick={() => setEmbedded(true)}>
                    Load website preview
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {c.webView.navigation === "toolbar" && (
          <div className="device-tools" style={{ color: c.theme.primary }}>
            <ArrowLeft size={14} />
            <span>{title}</span>
          </div>
        )}
        {!c.webView.fullScreen && (
          <div
            className="device-bottom"
            style={{ background: c.theme.navigationBar }}
          >
            <i />
          </div>
        )}
      </div>
      <p>
        {tab === "splash"
          ? "Illustration of your Android splash screen."
          : info?.embeddable
            ? "Sites can restrict framing or require scripts. If the embedded view is empty, use the website link."
            : info
              ? "Website shown as a summary. This site cannot be safely embedded."
              : "Inspect the website to check whether a sandboxed preview is available."}
      </p>
      {tab === "website" && info?.available && (
        <a href={info.url} target="_blank" rel="noreferrer">
          Open inspected website ↗
        </a>
      )}
      {(icon === "unavailable" || splash === "unavailable") && (
        <p role="alert">Saved artwork could not be loaded.</p>
      )}
    </section>
  );
}
