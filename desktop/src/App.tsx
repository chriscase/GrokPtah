// Stylesheets apply in the order they are first imported, and some of these
// override each other. Pinned here so that moving a component keeps the order.
import "./styles/agent-builder.css";
import "./styles/change-review.css";
import "./styles/studio-tokens.css";
import "./styles/operator.css";
import "./styles/command-home.css";
import "./styles/provider-routes.css";
import "./styles/routines.css";
import { LiveAnnouncerProvider } from "./components/LiveAnnouncer";
import { AppShell } from "./shell/AppShell";

export default function App() {
  return (
    <LiveAnnouncerProvider>
      <AppShell />
    </LiveAnnouncerProvider>
  );
}
