// Placeholder screen: proves the path web → /api → server. The app shell replaces it.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

function App() {
  const [status, setStatus] = useState("Asking the server…");

  useEffect(() => {
    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error(`/api/health answered ${response.status}`);
        const health: { model: boolean } = await response.json();
        setStatus(health.model ? "Server is up. Model key is set." : "Server is up. Model key is not set.");
      })
      .catch((cause: unknown) => setStatus(cause instanceof Error ? cause.message : String(cause)));
  }, []);

  return (
    <main>
      <h1>Unsaid</h1>
      <p role="status">{status}</p>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");
createRoot(root).render(<App />);
