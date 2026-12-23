import { StateCard } from "../components/StateCard";
import "../styles/studio-tokens.css";

/** Placeholder. W2-E (#609) replaces it. */
export function RuntimeScreen() {
  return (
    <div className="studio-ptah" style={{ padding: "var(--studio-space-5)" }}>
      <StateCard
        variant="proposed"
        title="Runtime screen is coming"
        description="Until then, connect to a service in the Agents panel."
      />
    </div>
  );
}
