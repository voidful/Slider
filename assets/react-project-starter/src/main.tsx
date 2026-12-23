import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { slideData } from "./data/slideData";
import { loadMath } from "./lib/math";
import "./styles.css";

// Math is typeset in the first render, so slides are fitted and animated with their final glyphs.
loadMath(slideData)
  .catch((error) => console.error("KaTeX did not load; equations show their LaTeX source", error))
  .finally(() => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
  });
