import type { FeedStatus } from "./useMarketFeed.ts";

// Small pill in the header that shows whether live data is flowing.
const STYLES: Record<FeedStatus, { label: string; dot: string; text: string }> =
  {
    live: { label: "Live", dot: "bg-emerald-400", text: "text-emerald-400" },
    connecting: {
      label: "Connecting",
      dot: "bg-neutral-500",
      text: "text-neutral-400",
    },
    reconnecting: {
      label: "Reconnecting",
      dot: "bg-amber-400 animate-pulse",
      text: "text-amber-400",
    },
  };

export function StatusBadge({ status }: { status: FeedStatus }) {
  const style = STYLES[status];
  return (
    <span
      className={`flex items-center gap-1.5 rounded-full border border-neutral-800 px-2 py-0.5 text-xs ${style.text}`}
    >
      <span className={`size-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
