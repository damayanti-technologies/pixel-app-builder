import { useState } from "react";
import {
  countChars,
  listingLimits,
  playDocs,
} from "@appdock/contracts/publishing";
const steps = [
  [
    "Access your developer account",
    "Sign in with the account that owns the app. Complete the identity checks that Play Console shows.",
    playDocs.console,
  ],
  [
    "Create the app",
    "Select Create app, choose its language and type, and check the package name before the first upload.",
    playDocs.setup,
  ],
  [
    "Write the listing",
    "Enter a title, short description, full description, category and contact details.",
    playDocs.setup,
  ],
  [
    "Upload store assets",
    "Use an icon, feature graphic and real screenshots from the devices you support.",
    playDocs.assets,
  ],
  [
    "Complete app content",
    "Declare ads, audience, content rating, and any sensitive permissions or restricted content.",
    playDocs.declarations,
  ],
  [
    "Describe data practices",
    "Review your website, embedded services and SDKs. Complete Data safety and supply your public privacy policy.",
    playDocs.safety,
  ],
  [
    "Set up access and testing",
    "Enter reviewer instructions in Play Console. Use the testing tracks required for your developer account.",
    playDocs.testing,
  ],
  [
    "Upload the signed bundle",
    "Download the tested AAB from AppDock and add it to the intended release track. Verify its package and version.",
    playDocs.signing,
  ],
  [
    "Review release warnings",
    "Open the release summary, fix blocking errors and assess each warning.",
    playDocs.release,
  ],
  [
    "Submit for review",
    "Send your changes for review in Play Console. Google determines approval and review timing.",
    playDocs.release,
  ],
];
export function PublishingGuide() {
  return (
    <>
      <h2>Publish with Google Play Console</h2>
      <ol className="play-guide">
        {steps.map(([title, body, url]) => (
          <li key={title}>
            <strong>{title}</strong>
            <p>
              {body} <a href={url}>Google Play guidance</a>
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
export const publicEdition = import.meta.env.VITE_PUBLIC_GUIDE_ONLY === "true";
export function PublicPublishing() {
  const [listing, setListing] = useState({ title: "", short: "", full: "" });
  return (
    <section className="wrap public-guide">
      <h1>Prepare your Play listing</h1>
      <p>
        Try your store copy here. This preview stays in this tab. Account
        sign-in and Android builds require a connected customer workspace.
      </p>
      {(Object.keys(listingLimits) as (keyof typeof listingLimits)[]).map(
        (k) => (
          <label key={k}>
            {
              {
                title: "App title",
                short: "Short description",
                full: "Full description",
              }[k]
            }
            <textarea
              value={listing[k]}
              onChange={(e) => setListing({ ...listing, [k]: e.target.value })}
            />
            <small>
              {countChars(listing[k])} / {listingLimits[k]} characters{" "}
              {countChars(listing[k]) > listingLimits[k] && " · Over limit"}
            </small>
          </label>
        ),
      )}
      <article>
        <h2>{listing.title || "Your app title"}</h2>
        <strong>{listing.short || "Your short description"}</strong>
        <p>{listing.full}</p>
      </article>
      <PublishingGuide />
    </section>
  );
}
