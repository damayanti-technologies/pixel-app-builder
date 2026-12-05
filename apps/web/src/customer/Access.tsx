import { useState } from "react";
import type { FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import type { Auth, User } from "firebase/auth";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Layers3, ShieldCheck } from "lucide-react";
import { Brand } from "../site/Sections";
import { Button, Input, ErrorState } from "../components/ui";
import { customerRequest, errorText } from "./service";
export function Consent() {
  return (
    <label className="consent">
      <input type="checkbox" name="accepted" required />
      <span>
        I accept the{" "}
        <Link to="/terms" target="_blank" rel="noopener">
          Terms and Conditions
        </Link>{" "}
        and{" "}
        <Link to="/privacy" target="_blank" rel="noopener">
          Privacy Policy
        </Link>
        .
      </span>
    </label>
  );
}
export function NameField({ value = "" }: { value?: string }) {
  return (
    <label>
      Full name
      <Input
        name="fullName"
        required
        maxLength={100}
        pattern=".*\S.*"
        defaultValue={value}
        autoComplete="name"
      />
    </label>
  );
}
export function Access({
  auth,
  user,
  path,
}: {
  auth: Auth | null;
  user: User | null;
  path: string;
}) {
  const signup = path === "/signup",
    reset = path === "/forgot-password";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!auth || busy) return;
    const form = new FormData(e.currentTarget),
      email = String(form.get("email")).trim(),
      password = String(form.get("password") ?? "");
    setError("");
    setNotice("");
    if (signup && password !== form.get("confirm")) {
      setError("Passwords must match.");
      return;
    }
    setBusy(true);
    try {
      if (reset) {
        try {
          await sendPasswordResetEmail(auth, email);
        } catch (err) {
          if ((err as { code?: string }).code !== "auth/user-not-found")
            throw err;
        }
        setNotice(
          "If an account exists for that email, check your inbox for a reset link.",
        );
      } else if (signup) {
        const account = await createUserWithEmailAndPassword(
          auth,
          email,
          password,
        );
        await customerRequest(account.user, "profile", "PUT", {
          fullName: String(form.get("fullName")).trim(),
          acceptedTermsAndPrivacy: form.get("accepted") === "on",
        });
      } else await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  if (user && !busy) return <Navigate to="/dashboard" replace />;
  const title = reset
    ? "Reset your password"
    : signup
      ? "Create your account"
      : "Welcome back";
  return (
    <div className="access">
      <div className="access-top">
        <Brand />
        <Link to="/">
          <ArrowLeft size={15} /> Back to website
        </Link>
      </div>
      <main className="access-grid">
        <div className="access-art">
          <div className="art-symbol">
            <Layers3 />
          </div>
          <div>
            <p className="kicker">Customer workspace</p>
            <h2>
              Your apps.
              <br />
              One workspace.
            </h2>
            <p>Manage your application projects and account in AppDock.</p>
          </div>
          <span>
            <ShieldCheck size={16} /> Powered by Pixel &amp; Potential
          </span>
        </div>
        <div className="access-pane">
          <h1>{title}</h1>
          <p>
            {reset
              ? "Enter your account email to request a reset link."
              : signup
                ? "Set up your AppDock customer workspace."
                : "Sign in to your AppDock workspace."}
          </p>
          {!auth && (
            <ErrorState>
              Account services are unavailable on this deployment. Firebase
              configuration is required.
            </ErrorState>
          )}
          <form onSubmit={submit}>
            <fieldset disabled={!auth || busy}>
              {signup && <NameField />}
              <label>
                Email address
                <Input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
              {!reset && (
                <label>
                  Password
                  <Input
                    type="password"
                    name="password"
                    aria-label="Password"
                    aria-describedby={signup ? "password-hint" : undefined}
                    minLength={signup ? 8 : undefined}
                    maxLength={4096}
                    required
                    autoComplete={signup ? "new-password" : "current-password"}
                  />
                  {signup && (
                    <small id="password-hint">Use at least 8 characters.</small>
                  )}
                </label>
              )}
              {signup && (
                <>
                  <label>
                    Confirm password
                    <Input
                      type="password"
                      name="confirm"
                      autoComplete="new-password"
                      required
                    />
                  </label>
                  <Consent />
                </>
              )}
              {!signup && !reset && (
                <Link to="/forgot-password">Forgot password?</Link>
              )}
              <Button className="customer-primary" type="submit">
                {busy
                  ? "Please wait…"
                  : reset
                    ? "Send reset email"
                    : signup
                      ? "Create account"
                      : "Sign in"}
                <ArrowRight size={16} />
              </Button>
            </fieldset>
          </form>
          {error && <ErrorState>{error}</ErrorState>}
          {notice && <p role="status">{notice}</p>}
          <p className="access-link">
            {signup
              ? "Already have an account? "
              : reset
                ? "Remember your password? "
                : "New to AppDock? "}
            <Link to={signup || reset ? "/login" : "/signup"}>
              {signup || reset ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
