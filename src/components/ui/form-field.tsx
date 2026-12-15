"use client";

import { AlertCircle, CheckCircle2, ChevronDown, Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { sec_form } from "@/messages/sections/form";

const messages = { form: sec_form } as const;

interface FieldRenderProps {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": boolean | undefined;
  "aria-required": boolean | undefined;
}

export interface FormFieldProps {
  label: string;
  /** Help text always visible under the field (doc 03 §3.4). */
  hint?: string;
  error?: string;
  success?: string;
  required?: boolean;
  children: (props: FieldRenderProps) => ReactNode;
  className?: string;
}

/**
 * Label always visible, hint below, error announced (text + icon, never color only).
 * Children receive the accessibility props to spread on the control.
 */
export function FormField({ label, hint, error, success, required, children, className }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="font-medium">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden>
            {" "}
            *
          </span>
        ) : (
          <span className="text-sm font-normal text-muted"> ({messages.form.optional.toLowerCase()})</span>
        )}
        {required && <span className="sr-only"> ({messages.form.required.toLowerCase()})</span>}
      </label>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        "aria-required": required || undefined,
      })}
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-sm font-medium text-danger">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {!error && success && (
        <p className="flex items-start gap-1.5 text-sm font-medium text-green">
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
          {success}
        </p>
      )}
    </div>
  );
}

export function Input({ className, icon: Icon, ...props }: ComponentProps<"input"> & { icon?: LucideIcon }) {
  const input = (
    <input
      className={cn(
        "border-line-strong min-h-13 w-full rounded-field border bg-surface px-4 text-base text-ink placeholder:text-muted",
        "aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
        "disabled:cursor-not-allowed disabled:bg-paper",
        Icon && "pr-12",
        className,
      )}
      {...props}
    />
  );
  if (!Icon) return input;
  return (
    // Full width even inside a flex row (e.g. after the "+241" prefix).
    <div className="relative w-full min-w-0 flex-1">
      {input}
      <Icon aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted" />
    </div>
  );
}

/** Password field with a "show" button (press state announced). Useful on a phone keyboard, where typos are common. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className={cn("pr-14", className)} />
      <button
        type="button"
        aria-pressed={shown}
        aria-label={messages.form.showPassword}
        onClick={() => setShown((value) => !value)}
        className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
      >
        {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
      </button>
    </div>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "border-line-strong min-h-32 w-full rounded-field border bg-surface px-4 py-3 text-base text-ink placeholder:text-muted",
        "aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Native select: the best control on an entry-level phone (system picker, no popover). Same look as Input.
 * The Radix `Select` of the kit stays for places where a custom list is worth its weight.
 */
export function NativeSelect({
  options,
  className,
  ...props
}: ComponentProps<"select"> & { options: readonly { value: string; label: string }[] }) {
  return (
    <div className="relative">
      <select
        className={cn(
          "border-line-strong min-h-13 w-full appearance-none rounded-field border bg-surface py-0 pr-11 pl-4 text-base text-ink",
          "disabled:cursor-not-allowed disabled:bg-paper aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
          className,
        )}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-ink"
      />
    </div>
  );
}

/**
 * A labelled text field and a labelled list for the GET filter forms of server pages: a server component cannot hand
 * FormField its render function (functions do not cross to the client), these take plain props instead.
 */
export function LabeledInput({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return <FormField label={label}>{(f) => <Input {...f} {...props} />}</FormField>;
}

export function LabeledSelect({
  label,
  ...props
}: ComponentProps<"select"> & { label: string; options: readonly { value: string; label: string }[] }) {
  return <FormField label={label}>{(f) => <NativeSelect {...f} {...props} />}</FormField>;
}
