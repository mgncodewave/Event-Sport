"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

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

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "min-h-12 w-full rounded-[14px] border border-line bg-white px-4 text-base text-navy placeholder:text-muted",
        "aria-invalid:border-danger aria-invalid:ring-1 aria-invalid:ring-danger",
        "disabled:cursor-not-allowed disabled:bg-mist",
        className,
      )}
      {...props}
    />
  );
}
