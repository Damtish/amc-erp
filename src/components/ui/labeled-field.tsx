import type { InputHTMLAttributes } from "react";

type LabeledFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  helperText?: string;
};

export function LabeledField({
  id,
  label,
  helperText,
  className = "",
  ...props
}: LabeledFieldProps) {
  const helperId = helperText ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="text-sm font-medium text-slate-200"
      >
        {label}
      </label>
      <input
        id={id}
        aria-describedby={helperId}
        className={`block w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus-visible:border-amber-300/70 focus-visible:ring-2 focus-visible:ring-amber-300/40 ${className}`.trim()}
        {...props}
      />
      {helperText ? (
        <p id={helperId} className="text-xs leading-5 text-slate-400">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
