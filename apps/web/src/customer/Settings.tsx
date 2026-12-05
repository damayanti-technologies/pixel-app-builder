import { useState } from "react";
import { getAuth, signOut, sendPasswordResetEmail } from "firebase/auth";
import type { User as FirebaseUser } from "firebase/auth";
import type { User } from "@appdock/contracts";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Button, ErrorState } from "../components/ui";
import { NameField } from "./Access";
import { customerRequest, errorText, formatDate } from "./service";
export function SignOut() {
  const [confirm, setConfirm] = useState(false),
    [error, setError] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="logout">
      {confirm ? (
        <>
          <p>Log out of AppDock?</p>
          <Button
            onClick={async () => {
              try {
                await signOut(getAuth());
                navigate("/login", { replace: true });
              } catch {
                setError(true);
              }
            }}
          >
            Confirm logout
          </Button>
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
        </>
      ) : (
        <Button onClick={() => setConfirm(true)}>
          <LogOut size={15} /> Logout
        </Button>
      )}
      {error && <ErrorState>Logout failed. Please try again.</ErrorState>}
    </div>
  );
}
export function SettingsPage({
  user,
  profile,
  onUpdate,
}: {
  user: FirebaseUser;
  profile: User;
  onUpdate: (p: User) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  return (
    <div className="customer-card">
      <h2>Profile details</h2>
      <p>{profile.email}</p>
      <p>Account created {formatDate(profile.createdAt)}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const fullName = String(
            new FormData(e.currentTarget).get("fullName"),
          ).trim();
          setBusy(true);
          setError("");
          setMessage("");
          try {
            onUpdate(
              await customerRequest<User>(user, "profile", "PATCH", {
                fullName,
              }),
            );
            setMessage("Profile updated.");
          } catch {
            setError("Could not save your name. Please try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <NameField value={profile.fullName} />
        <Button className="customer-primary" type="submit" disabled={busy}>
          Save changes
        </Button>
      </form>
      <hr />
      <h2>Account access</h2>
      <div className="customer-actions">
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            setMessage("");
            try {
              await sendPasswordResetEmail(getAuth(), profile.email);
              setMessage("Password reset requested. Check your inbox.");
            } catch (e) {
              setError(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Request password reset
        </Button>
        <SignOut />
      </div>
      {message && <p role="status">{message}</p>}
      {error && <ErrorState>{error}</ErrorState>}
    </div>
  );
}
