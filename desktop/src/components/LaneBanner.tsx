import { useId } from "react";
import "../styles/components/LaneBanner.css";

export type BannerTone = "info" | "attention" | "danger" | "review" | "muted";

export interface BannerAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Shown as visible text and linked to the button when it is disabled. */
  disabledReason?: string;
}

export interface LaneBannerProps {
  tone: BannerTone;
  /** What happened, in one sentence. */
  title: string;
  /** What is preserved, e.g. "Transcript, Runs and checkpoints are preserved." */
  preserved?: string;
  primaryAction?: BannerAction;
  /** At most two, rendered as quiet buttons. */
  secondaryActions?: BannerAction[];
  /** Raw paths, ids and OS errors (D14). Hidden behind "Technical details". */
  technicalDetail?: string | null;
  /** Used in the region's accessible name. */
  laneTitle?: string;
}

export const MAX_SECONDARY_ACTIONS = 2;

export const BANNER_MARKS: Record<BannerTone, string> = {
  info: "i",
  attention: "!",
  danger: "✕",
  review: "?",
  muted: "◌",
};

/** Lane-level condition strip: what happened, what is preserved, one next action. */
export function LaneBanner({
  tone,
  title,
  preserved,
  primaryAction,
  secondaryActions = [],
  technicalDetail,
  laneTitle,
}: LaneBannerProps) {
  const baseId = useId();
  if (secondaryActions.length > MAX_SECONDARY_ACTIONS) {
    console.error(
      `LaneBanner accepts at most ${MAX_SECONDARY_ACTIONS} secondary actions; got ${secondaryActions.length}. Only the first ${MAX_SECONDARY_ACTIONS} render.`,
    );
  }
  const secondaries = secondaryActions.slice(0, MAX_SECONDARY_ACTIONS);
  const hasActions = Boolean(primaryAction) || secondaries.length > 0;
  const announce = tone === "danger" ? "alert" : "status";

  return (
    <section
      className={`lane-banner lane-banner--tone-${tone}`}
      data-tone={tone}
      aria-label={laneTitle ? `Lane status: ${laneTitle}` : "Lane status"}
    >
      <span className="lane-banner-mark" aria-hidden="true">
        {BANNER_MARKS[tone]}
      </span>
      <div className="lane-banner-text">
        <p
          className="lane-banner-title"
          role={announce}
          aria-live={announce === "status" ? "polite" : undefined}
        >
          {title}
        </p>
        {preserved && <p className="lane-banner-preserved">{preserved}</p>}
        {technicalDetail && (
          <details className="lane-banner-details">
            <summary>Technical details</summary>
            <pre>{technicalDetail}</pre>
          </details>
        )}
      </div>
      {hasActions && (
        <div className="lane-banner-actions">
          {primaryAction && (
            <BannerButton action={primaryAction} variant="primary" reasonId={`${baseId}-primary-reason`} />
          )}
          {secondaries.map((action, index) => (
            <BannerButton
              key={`${index}-${action.label}`}
              action={action}
              variant="quiet"
              reasonId={`${baseId}-secondary-${index}-reason`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function BannerButton({
  action,
  variant,
  reasonId,
}: {
  action: BannerAction;
  variant: "primary" | "quiet";
  reasonId: string;
}) {
  const showReason = Boolean(action.disabled && action.disabledReason);
  return (
    <span className="lane-banner-action">
      <button
        type="button"
        className={variant === "primary" ? "primary" : "lane-banner-quiet"}
        onClick={action.onClick}
        disabled={action.disabled}
        aria-describedby={showReason ? reasonId : undefined}
      >
        {action.label}
      </button>
      {showReason && (
        <span id={reasonId} className="lane-banner-disabled-reason">
          {action.disabledReason}
        </span>
      )}
    </span>
  );
}
