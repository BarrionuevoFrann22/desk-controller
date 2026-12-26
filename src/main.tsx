import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { OsdOverlay } from "./components/OsdOverlay";

const isOsdView =
  new URLSearchParams(window.location.search).get("view") === "osd";

if (isOsdView) {
  document.documentElement.classList.add("osd-mode");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isOsdView ? <OsdOverlay /> : <App />}</React.StrictMode>
);