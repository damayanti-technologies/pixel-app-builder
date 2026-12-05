import type { Auth, User } from "firebase/auth";
import { lazy, Suspense, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Loading } from "./components/ui";
import { PublicSite } from "./site/PublicSite";
const Foundation = lazy(() =>
  import("./Foundation").then((module) => ({ default: module.Foundation })),
);
const Customer = lazy(() => import("./customer/Customer"));

export function App({ auth }: { auth: Auth | null }) {
  const [user, setUser] = useState<User | null | undefined>(
    auth ? undefined : null,
  );
  useEffect(
    () => auth?.onAuthStateChanged(setUser, () => setUser(null)),
    [auth],
  );
  const { pathname } = useLocation();
  if (
    /^\/(login|signup|forgot-password)\/?$/.test(pathname) ||
    /^\/dashboard(?:\/|$)/.test(pathname)
  )
    return (
      <Suspense fallback={<Loading />}>
        <Customer auth={auth} user={user} />
      </Suspense>
    );
  return ["/workspace", "/status", "/architecture"].includes(
    pathname.replace(/\/$/, ""),
  ) ? (
    <Suspense fallback={<Loading />}>
      <Foundation />
    </Suspense>
  ) : (
    <PublicSite signedIn={!!user} />
  );
}
