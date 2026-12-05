import { useState } from "react";
import {
  categories,
  type Configuration,
  type AssetSlot,
} from "@appdock/contracts/settings";
import { Input, ErrorState } from "../../components/ui";
export const presets = {
  Lavender: ["#7043c6", "#aa8dd4", "#faf8fc", "#332044", "#251e33"],
  Forest: ["#29654a", "#9bbda6", "#f4faf4", "#214a38", "#193329"],
  Ocean: ["#285da0", "#8cb9db", "#f3f8ff", "#203854", "#17283c"],
};
export function Details({
  c,
  edit,
}: {
  c: Configuration;
  edit: (c: Partial<Configuration>) => void;
}) {
  return (
    <>
      <label>
        Application name
        <Input
          value={c.name}
          maxLength={60}
          onChange={(e) => edit({ name: e.target.value })}
        />
      </label>
      <label>
        Package identifier
        <Input
          value={c.packageId}
          placeholder="com.example.myapp"
          onChange={(e) => edit({ packageId: e.target.value })}
        />
        <small>Keep this identifier for future updates on Google Play.</small>
      </label>
      <label>
        Short description
        <textarea
          rows={3}
          maxLength={240}
          value={c.description}
          onChange={(e) => edit({ description: e.target.value })}
        />
      </label>
      <label>
        Category
        <select
          value={c.category}
          onChange={(e) =>
            edit({ category: e.target.value as Configuration["category"] })
          }
        >
          {categories.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    </>
  );
}
export function Upload({
  slot,
  exists,
  onChange,
  onBusy,
}: {
  slot: AssetSlot;
  exists: boolean;
  onChange: (s: string) => void;
  onBusy: (b: boolean) => void;
}) {
  const [error, setError] = useState("");
  const title = slot === "icon" ? "Application icon" : "Splash artwork";
  return (
    <div className="upload-field">
      <label>
        {title}
        <small>
          {slot === "icon"
            ? "Recommended 512 × 512."
            : "Use a transparent logo for the splash screen."}{" "}
          PNG, up to 2 MiB.
        </small>
        {exists && (
          <small>Artwork selected. Choose another PNG to replace it.</small>
        )}
        <input
          type="file"
          accept="image/png"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            onBusy(true);
            try {
              if (file.type !== "image/png" || file.size > 2097152)
                throw Error("Choose a PNG of up to 2 MiB.");
              const sig = new Uint8Array(await file.slice(0, 24).arrayBuffer());
              if (
                sig.length !== 24 ||
                sig.slice(0, 8).join() !== "137,80,78,71,13,10,26,10"
              )
                throw Error("This file is not a PNG image.");
              const dims = new DataView(sig.buffer);
              if (dims.getUint32(16) * dims.getUint32(20) > 16777216)
                throw Error("Choose an image of up to 16 megapixels.");
              const bmp = await createImageBitmap(file);
              bmp.close();
              const data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = reject;
                reader.readAsDataURL(file);
              });
              onChange(data);
            } catch (err) {
              setError(
                err instanceof Error && err.message.startsWith("Choose")
                  ? err.message
                  : "Choose a valid PNG image.",
              );
            } finally {
              onBusy(false);
            }
          }}
        />
      </label>
      {exists && (
        <button type="button" onClick={() => onChange("remove")}>
          Remove {title.toLowerCase()}
        </button>
      )}
      {error && <ErrorState>{error}</ErrorState>}
    </div>
  );
}
export function Appearance({
  c,
  edit,
}: {
  c: Configuration;
  edit: (s: Partial<Configuration>) => void;
}) {
  const colors = {
    primary: "Primary color",
    secondary: "Secondary color",
    background: "Background color",
    statusBar: "Status bar color",
    navigationBar: "Navigation bar color",
  };
  return (
    <>
      <h3>Splash screen</h3>
      <div className="color-field">
        <label>
          Splash background
          <input
            type="color"
            value={c.splash.background}
            onChange={(e) =>
              edit({ splash: { ...c.splash, background: e.target.value } })
            }
          />
        </label>
      </div>
      <label>
        Logo alignment
        <select
          value={c.splash.alignment}
          onChange={(e) =>
            edit({
              splash: {
                ...c.splash,
                alignment: e.target
                  .value as Configuration["splash"]["alignment"],
              },
            })
          }
        >
          {["top", "center", "bottom"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={c.splash.showName}
          onChange={(e) =>
            edit({ splash: { ...c.splash, showName: e.target.checked } })
          }
        />
        Display application name on splash
      </label>
      <h3>Theme colors</h3>
      <div className="preset-list">
        {Object.entries(presets).map(([name, values]) => (
          <button
            type="button"
            key={name}
            onClick={() =>
              edit({
                theme: {
                  primary: values[0],
                  secondary: values[1],
                  background: values[2],
                  statusBar: values[3],
                  navigationBar: values[4],
                },
              })
            }
          >
            <i style={{ background: values[0] }} />
            {name}
          </button>
        ))}
      </div>
      <div className="color-grid">
        {(Object.keys(colors) as (keyof typeof colors)[]).map((key) => (
          <label key={key}>
            {colors[key]}
            <span>
              <input
                type="color"
                value={c.theme[key]}
                onChange={(e) =>
                  edit({ theme: { ...c.theme, [key]: e.target.value } })
                }
              />
              <code>{c.theme[key]}</code>
            </span>
          </label>
        ))}
      </div>
    </>
  );
}
export function Navigation({
  c,
  edit,
}: {
  c: Configuration;
  edit: (s: Partial<Configuration>) => void;
}) {
  const w = c.webView;
  const choices = [
    [
      "externalLinks",
      "External links",
      [
        ["block", "Block external links"],
        ["browser", "Open in system browser"],
        ["webview", "Keep same-origin links in WebView"],
      ],
    ],
    [
      "navigation",
      "Website navigation",
      [
        ["system", "System controls"],
        ["toolbar", "Show app toolbar"],
      ],
    ],
    [
      "backButton",
      "Back button",
      [
        ["history", "Go back through website history"],
        ["confirmExit", "Confirm before exiting"],
      ],
    ],
    [
      "errorPage",
      "Connection error",
      [
        ["retry", "Show a retry action"],
        ["message", "Show an error message"],
      ],
    ],
  ] as const;
  return (
    <>
      {choices.map(([key, label, options]) => (
        <label key={key}>
          {label}
          <select
            value={w[key]}
            onChange={(e) => edit({ webView: { ...w, [key]: e.target.value } })}
          >
            {options.map(([v, t]) => (
              <option value={v} key={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      ))}
      {(
        [
          ["pullToRefresh", "Pull to refresh"],
          ["loadingIndicator", "Show loading indicator"],
          ["fullScreen", "Full-screen display"],
        ] as const
      ).map(([key, label]) => (
        <label className="check" key={key}>
          <input
            type="checkbox"
            checked={w[key]}
            onChange={(e) =>
              edit({ webView: { ...w, [key]: e.target.checked } })
            }
          />
          {label}
        </label>
      ))}
      <p className="field-note">
        The app opens links to other HTTPS websites in the system browser unless
        you block external links.
      </p>
    </>
  );
}
