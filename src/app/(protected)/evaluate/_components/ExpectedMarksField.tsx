"use client";

// "How many marks do you expect?", asked just before a written answer is
// marked. Marking waits for a choice, and "Not sure" always counts as one, so
// nobody is forced to guess. See ../_lib/expected-marks.ts for where the
// choice goes (nowhere but this page).

import { useId } from "react";
import { formatMarks } from "../_lib/feedback";
import { markOptions, type ExpectedMarks } from "../_lib/expected-marks";
import { inputBase } from "@/lib/ui";

/** Above this, a row of buttons becomes a wall of them, so use a dropdown. */
const MAX_BUTTON_TOTAL = 10;

const choice =
  "grid h-11 min-w-11 cursor-pointer place-items-center rounded-xl border border-border bg-card px-3 text-sm font-medium tabular-nums text-foreground/90 transition-colors hover:border-foreground/30 has-[:checked]:border-accent has-[:checked]:bg-accent-subtle has-[:checked]:text-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent";

export function ExpectedMarksField({
  total,
  value,
  onChange,
  disabled = false,
}: {
  total: number | null;
  /** null until the student chooses. */
  value: ExpectedMarks | null;
  onChange: (value: ExpectedMarks) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const options = markOptions(total);
  if (total === null || !options.length) return null;

  const legend = (
    <>
      How many marks do you expect?{" "}
      <span className="font-normal text-muted-foreground">Out of {formatMarks(total)}</span>
    </>
  );
  const hint = (
    <p id={`${id}-hint`} className="m-0 mt-2 text-xs leading-relaxed text-muted-foreground">
      This won’t affect your marks. We’ll show how close you were.
    </p>
  );

  if (total > MAX_BUTTON_TOTAL) {
    return (
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-foreground">
          {legend}
        </label>
        <select
          id={id}
          aria-describedby={`${id}-hint`}
          value={value === null ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "unsure" ? "unsure" : Number(e.target.value))}
          disabled={disabled}
          className={`${inputBase} mt-3 h-11 w-full disabled:opacity-50`}
        >
          <option value="" disabled>
            Choose a mark
          </option>
          {options.map((n) => (
            <option key={n} value={n}>
              {formatMarks(n)}
            </option>
          ))}
          <option value="unsure">Not sure</option>
        </select>
        {hint}
      </div>
    );
  }

  return (
    <fieldset disabled={disabled} aria-describedby={`${id}-hint`} className="m-0 min-w-0 border-0 p-0">
      <legend className="p-0 text-sm font-semibold text-foreground">{legend}</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {[...options, "unsure" as const].map((option) => (
          <label key={option} className={choice}>
            <input
              type="radio"
              name={id}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {option === "unsure" ? "Not sure" : formatMarks(option)}
          </label>
        ))}
      </div>
      {hint}
    </fieldset>
  );
}
