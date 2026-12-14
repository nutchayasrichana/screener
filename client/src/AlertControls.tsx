import { useState } from "react";
import type { AlertSettings } from "./alerts.ts";
import { unlockSound } from "./sound.ts";

// Header controls: the alert threshold, a sound on/off button,
// and how many coins are alerting right now.
export function AlertControls({
  settings,
  onChange,
  alertCount,
}: {
  settings: AlertSettings;
  onChange: (settings: AlertSettings) => void;
  alertCount: number;
}) {
  // What is typed in the box, kept as text so the user can clear it while
  // typing. The real threshold only changes when the text is a valid number.
  const [draft, setDraft] = useState(String(settings.threshold));

  function handleThreshold(text: string): void {
    setDraft(text);
    const value = Number(text);
    if (text.trim() !== "" && Number.isFinite(value) && value >= 0) {
      onChange({ ...settings, threshold: value });
    }
  }

  function toggleSound(): void {
    if (!settings.sound) unlockSound(); // this click lets the browser play sound
    onChange({ ...settings, sound: !settings.sound });
  }

  return (
    <div className="flex items-center gap-2 text-xs text-neutral-400">
      <label className="flex items-center gap-1.5">
        Alert ≥
        <input
          type="number"
          min={0}
          step={0.5}
          value={draft}
          onChange={(event) => handleThreshold(event.target.value)}
          title="Highlight coins that moved at least this % in 5 minutes. 0 = off."
          className="w-14 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-1 text-right text-sm text-neutral-200 focus:border-neutral-600 focus:outline-none"
        />
        % in 5m
      </label>
      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={settings.sound}
        aria-label={
          settings.sound ? "Turn alert sound off" : "Turn alert sound on"
        }
        title={settings.sound ? "Sound on" : "Sound off"}
        className={`cursor-pointer rounded border border-neutral-800 px-1.5 py-1 ${settings.sound ? "text-amber-400" : "text-neutral-600 hover:text-neutral-400"}`}
      >
        {settings.sound ? "🔔" : "🔕"}
      </button>
      {settings.threshold > 0 && alertCount > 0 && (
        <span className="text-amber-400">{alertCount} alerting</span>
      )}
    </div>
  );
}
