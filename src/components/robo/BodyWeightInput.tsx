"use client";
import { isCompleteBodyWeight, maskBodyWeight, normaliseBodyWeight } from "@/lib/robo/bodyWeight";

/**
 * CR-007: the Robo2 body weight (kg), typed as digits with the decimal point
 * put in automatically — 129 reads 12.9, 1299 reads 12.99, and 12 reads 12.00
 * once the field is left. The rules are lib/robo/bodyWeight.ts.
 *
 * Built like TimeInput: a whole weight (XX.XX, four digits) is a known end, so
 * `onComplete` fires the moment it is reached and the form moves the cursor
 * on to Robo2 cycle time — the same way a whole In time moves it to Out time.
 */
export function BodyWeightInput({
  value, onChange, onComplete, className = "", disabled, ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  /** Fired on the transition into a whole XX.XX weight, with the input. */
  onComplete?: (el: HTMLInputElement) => void;
  className?: string;
  disabled?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "className" | "disabled">) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      value={value}
      disabled={disabled}
      onChange={(e) => {
        const masked = maskBodyWeight(e.target.value);
        onChange(masked);
        if (onComplete && isCompleteBodyWeight(masked) && !isCompleteBodyWeight(value)) {
          // One frame later, once "12.09" is on screen: moving the cursor here
          // would blur the field while it still holds the raw "1209" just
          // typed, and onBlur would write that back over the formatted value.
          const el = e.currentTarget;
          requestAnimationFrame(() => onComplete(el));
        }
      }}
      onBlur={(e) => onChange(normaliseBodyWeight(e.target.value))}
      className={className}
    />
  );
}
