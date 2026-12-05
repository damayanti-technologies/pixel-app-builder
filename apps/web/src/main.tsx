import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "@fontsource-variable/dm-sans/wght.css";
import "./style.css";
import { App } from "./App";
import { ErrorState } from "./components/ui";

const root = createRoot(document.getElementById("root")!);
async function start() {
  let auth = null;
  if (
    import.meta.env.VITE_FIREBASE_ENABLED &&
    import.meta.env.VITE_FIREBASE_ENABLED !== "false"
  ) {
    const { initFirebase } = await import("./lib/firebase");
    auth = initFirebase(import.meta.env)?.auth ?? null;
  }
  const router = createBrowserRouter([
    { path: "*", element: <App auth={auth} /> },
  ], { basename: import.meta.env.BASE_URL });
  root.render(<RouterProvider router={router} />);
}
start().catch(() =>
  root.render(
    <main>
      <h1>AppDock setup</h1>
      <ErrorState>
        Check the Firebase web settings and restart the application.
      </ErrorState>
    </main>,
  ),
);
