import { useState } from "react";
import { Mail, ArrowRight } from "lucide-react";
import { Button, ErrorState, Input } from "../components/ui";
import { contactDetails } from "./content";

const fields = [
  { key: "name", label: "Name", max: 100, type: "text" },
  { key: "email", label: "Email", max: 254, type: "email" },
  { key: "subject", label: "Subject", max: 160, type: "text" },
  { key: "message", label: "Message", max: 4000, type: "text" },
] as const;
export function prepareEnquiry(form: FormData) {
  return Object.fromEntries(
    fields.map(({ key }) => [key, String(form.get(key) ?? "").trim()]),
  );
}
export function Contact() {
  const [result, setResult] = useState<"ready" | "invalid" | null>(null);
  return (
    <div className="contact-layout">
      <div>
        <p className="kicker">Contact</p>
        <h2>Get in touch.</h2>
        <p>Prepare a product enquiry for Pixel &amp; Potential.</p>
        <div className="contact-info">
          <Mail size={18} />
          {contactDetails.email ? (
            <a href={"mailto:" + contactDetails.email}>
              {contactDetails.email}
            </a>
          ) : (
            "Contact address awaiting confirmation"
          )}
        </div>
      </div>
      <form
        onChange={() => setResult(null)}
        onInvalid={() => setResult("invalid")}
        onSubmit={(e) => {
          e.preventDefault();
          const draft = prepareEnquiry(new FormData(e.currentTarget));
          const empty = fields.find(({ key }) => !draft[key]);
          if (empty) {
            setResult("invalid");
            (
              e.currentTarget.elements.namedItem(empty.key) as HTMLElement
            ).focus();
            return;
          }
          setResult("ready");
        }}
      >
        <div className="form-grid">
          {fields.map(({ key, label, max, type }) => (
            <label key={key} className={"field " + key}>
              {label}
              {key === "message" ? (
                <textarea name={key} required maxLength={max} rows={4} />
              ) : (
                <Input
                  type={type}
                  name={key}
                  required
                  maxLength={max}
                  autoComplete={key === "name" || key === "email" ? key : "off"}
                />
              )}
            </label>
          ))}
        </div>
        <p>Preview only. Your draft stays on this page. Delivery is planned.</p>
        <Button type="submit" className="primary">
          Check enquiry <ArrowRight size={16} />
        </Button>
        {result === "ready" && (
          <p role="status">
            Draft checked. All fields are complete. Your enquiry has not been
            sent or stored.
          </p>
        )}
        {result === "invalid" && (
          <ErrorState>
            Complete each field and enter a valid email address.
          </ErrorState>
        )}
      </form>
    </div>
  );
}
