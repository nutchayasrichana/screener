import type { ExchangeId } from "@screener/shared";
import { EXCHANGES, parseExchangeId } from "./exchanges.ts";

// Dropdown in the header for choosing which exchange's markets to show.
export function ExchangePicker({
  value,
  onChange,
}: {
  value: ExchangeId;
  onChange: (id: ExchangeId) => void;
}) {
  return (
    <select
      value={value}
      onChange={(event) => {
        const id = parseExchangeId(event.target.value);
        if (id) onChange(id);
      }}
      aria-label="Exchange"
      className="cursor-pointer rounded border border-neutral-800 bg-neutral-900 px-2 py-1 text-sm text-neutral-200 focus:border-neutral-600 focus:outline-none"
    >
      {EXCHANGES.map((exchange) => (
        <option key={exchange.id} value={exchange.id}>
          {exchange.label}
        </option>
      ))}
    </select>
  );
}
