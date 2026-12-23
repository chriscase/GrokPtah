import { StateCard } from "../components/StateCard";
import "../styles/studio-tokens.css";

/** Placeholder. W2-A (#605) replaces it. */
export function LanesScreen() {
  return (
    <div className="studio-ptah" style={{ padding: "var(--studio-space-5)" }}>
      <StateCard
        variant="proposed"
        title="Lanes library is coming"
        description="Until then, find every Lane in the sidebar and under Browse."
      />
    </div>
  );
}
