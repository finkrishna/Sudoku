import { lazy, Suspense, useEffect, useState } from "react";
import ReviewPage from "./review/ReviewPage";

const LiveCamera = lazy(() => import("./live/LiveCamera"));

function routeFromHash(): "live" | "review" {
  return window.location.hash === "#live" ? "live" : "review";
}

export default function App() {
  const [route, setRoute] = useState(routeFromHash);

  useEffect(() => {
    function onHashChange() {
      setRoute(routeFromHash());
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (route === "live") {
    return (
      <Suspense fallback={<p>Loading the camera…</p>}>
        <LiveCamera />
      </Suspense>
    );
  }
  return <ReviewPage />;
}
