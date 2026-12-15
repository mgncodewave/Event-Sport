"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Checkbox with a visible label. Never pre-checked for consents (doc 08 §4): `defaultChecked` is not offered. */
export function Checkbox({
  label,
  description,
  className,
  ...props
}: Omit<ComponentProps<typeof CheckboxPrimitive.Root>, "defaultChecked"> & { label: string; description?: string }) {
  const id = useId();
  return (
    <div className={cn("flex min-h-11 items-center gap-3", className)}>
      <CheckboxPrimitive.Root
        id={id}
        aria-describedby={description ? `${id}-desc` : undefined}
        className="flex size-6 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-surface data-[state=checked]:border-green data-[state=checked]:bg-green"
        {...props}
      >
        <CheckboxPrimitive.Indicator>
          <Check aria-hidden className="size-4 text-white" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <div>
        <label htmlFor={id} className="cursor-pointer font-medium">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="text-sm text-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

export function RadioGroup({
  options,
  legend,
  className,
  ...props
}: ComponentProps<typeof RadioGroupPrimitive.Root> & { options: RadioOption[]; legend: string }) {
  const id = useId();
  return (
    <fieldset className={className}>
      <legend className="mb-2 font-medium">{legend}</legend>
      <RadioGroupPrimitive.Root className="flex flex-col gap-2" {...props}>
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-field border border-line px-4 py-2 has-[[data-state=checked]]:border-forest has-[[data-state=checked]]:bg-forest-bg"
          >
            <RadioGroupPrimitive.Item
              id={`${id}-${option.value}`}
              value={option.value}
              className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-surface"
            >
              <RadioGroupPrimitive.Indicator className="size-3 rounded-full bg-forest" />
            </RadioGroupPrimitive.Item>
            <span>
              <span className="font-medium">{option.label}</span>
              {option.description && <span className="block text-sm text-muted">{option.description}</span>}
            </span>
          </label>
        ))}
      </RadioGroupPrimitive.Root>
    </fieldset>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export function Select({
  options,
  placeholder,
  id,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: ComponentProps<typeof SelectPrimitive.Root> & {
  options: SelectOption[];
  placeholder: string;
  id?: string;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  return (
    <SelectPrimitive.Root {...props}>
      <SelectPrimitive.Trigger
        id={id}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={cn(
          "border-line-strong flex min-h-12 w-full items-center justify-between rounded-field border bg-surface px-4 text-left aria-invalid:border-danger",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown aria-hidden className="size-5" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-field border border-line bg-surface shadow-soft"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-3 outline-none data-highlighted:bg-paper data-[state=checked]:font-bold"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check aria-hidden className="size-4 text-green" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
