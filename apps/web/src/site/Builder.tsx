import {
  BatteryFull,
  Check,
  Globe2,
  Image,
  Layers3,
  Menu,
  Mountain,
  Signal,
  SlidersHorizontal,
  Wifi,
} from "lucide-react";
import landscape from "../assets/alpine.webp";

function Phone({ small }: { small: boolean }) {
  return (
    <div className="demo-phone">
      <div className="phone-status">
        <b>9:41</b>
        <span>
          <Signal />
          <Wifi />
          <BatteryFull />
        </span>
      </div>
      <div className="phone-nav">
        <Mountain />
        Alpine
        <Menu />
      </div>
      <div className="phone-photo">
        <img src={landscape} alt="" loading={small ? "eager" : "lazy"} />
        <div>
          <small>FIELD JOURNAL</small>
          <strong>
            Into the
            <br />
            alpine.
          </strong>
        </div>
      </div>
      <div className="phone-story">
        <small>TRAVEL NOTES</small>
        <b>Above the treeline</b>
        <p>A field guide to the high country.</p>
      </div>
      <i />
    </div>
  );
}
export function Builder({ compact = false }: { compact?: boolean }) {
  return (
    <figure
      className={"builder-figure " + (compact ? "compact" : "expanded")}
      aria-label="Illustrative AppDock builder with website and theme settings beside an Android preview of Alpine Journal"
    >
      <div className="builder-art" aria-hidden="true">
        <div className="studio">
          <div className="studio-bar">
            <span>
              <i />
              <i />
              <i />
            </span>
            AppDock Studio
          </div>
          <div className="studio-body">
            <strong>
              <span>
                <SlidersHorizontal />
              </span>{" "}
              App configuration
            </strong>
            <small>Website URL</small>
            <div className="sample-input">
              <Globe2 />
              alpine.example
            </div>
            <small>Application name</small>
            <div className="sample-input">Alpine Journal</div>
            {!compact && (
              <>
                <small>Package identifier</small>
                <div className="sample-input">com.example.alpine</div>
                <div className="sample-assets">
                  <span>
                    <Image />
                    Upload app icon
                  </span>
                  <span>
                    <Layers3 />
                    Splash: Alpine
                  </span>
                </div>
              </>
            )}
            <small>Theme color</small>
            <div className="swatches">
              {["#7748c9", "#ae91e5", "#d7c8ed", "#c1d9cf", "#3d424a"].map(
                (color, i) => (
                  <span key={color} style={{ background: color }}>
                    {i === 0 && <Check />}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>
        <Phone small={compact} />
      </div>
      <figcaption>
        <span />
        Illustrative builder preview
      </figcaption>
    </figure>
  );
}
