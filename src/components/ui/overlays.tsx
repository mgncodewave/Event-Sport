"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { sec_ui } from "@/messages/sections/ui";

const messages = { ui: sec_ui } as const;

/** Modal with focus trap and Escape to close (Radix). */
export function Dialog({
  trigger,
  title,
  description,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Root> & {
  trigger: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root {...props}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/60" />
        <DialogPrimitive.Content
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-card bg-surface p-6 shadow-soft"
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <DialogPrimitive.Title className="h-sub pr-10">{title}</DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description className="mt-1 text-muted">{description}</DialogPrimitive.Description>
          )}
          <div className="mt-4">{children}</div>
          <DialogPrimitive.Close
            className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full hover:bg-paper"
            aria-label={messages.ui.close}
          >
            <X aria-hidden className="size-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const DialogClose = DialogPrimitive.Close;

export interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
}

export function Tabs({
  items,
  label,
  ...props
}: ComponentProps<typeof TabsPrimitive.Root> & { items: TabItem[]; label: string }) {
  return (
    <TabsPrimitive.Root {...props}>
      <TabsPrimitive.List aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
        {items.map((item) => (
          <TabsPrimitive.Trigger
            key={item.value}
            value={item.value}
            className="min-h-11 border-b-[3px] border-transparent px-4 font-medium text-muted data-[state=active]:border-forest data-[state=active]:text-ink"
          >
            {item.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map((item) => (
        <TabsPrimitive.Content key={item.value} value={item.value} className="pt-4">
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}

type ToastTone = "info" | "success" | "warning" | "error";

const toastStyle: Record<ToastTone, { className: string; icon: LucideIcon }> = {
  info: { className: "border-forest", icon: Info },
  success: { className: "border-green", icon: CheckCircle2 },
  warning: { className: "border-warning", icon: AlertTriangle },
  error: { className: "border-danger", icon: XCircle },
};

export const ToastProvider = ToastPrimitive.Provider;

export function ToastViewport() {
  return (
    <ToastPrimitive.Viewport className="fixed right-0 bottom-0 z-50 flex w-full max-w-sm flex-col gap-2 p-4 outline-none" />
  );
}

/**
 * Toast. A toast that carries an action does not disappear on its own (doc 03 §3.4):
 * pass `action` and the duration becomes infinite.
 */
export function Toast({
  tone = "info",
  title,
  description,
  action,
  ...props
}: ComponentProps<typeof ToastPrimitive.Root> & {
  tone?: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; altText: string; onClick: () => void };
}) {
  const { className, icon: Icon } = toastStyle[tone];
  return (
    <ToastPrimitive.Root
      type={tone === "error" ? "foreground" : "background"}
      duration={action ? Number.POSITIVE_INFINITY : 6000}
      className={cn("flex items-start gap-3 rounded-field border-l-4 bg-surface p-4 shadow-soft", className)}
      {...props}
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="flex-1">
        <ToastPrimitive.Title className="font-bold">{title}</ToastPrimitive.Title>
        {description && (
          <ToastPrimitive.Description className="text-sm text-muted">{description}</ToastPrimitive.Description>
        )}
        {action && (
          <ToastPrimitive.Action altText={action.altText} asChild>
            <button type="button" onClick={action.onClick} className="mt-2 min-h-11 font-bold text-forest underline">
              {action.label}
            </button>
          </ToastPrimitive.Action>
        )}
      </div>
      <ToastPrimitive.Close
        aria-label={messages.ui.close}
        className="flex size-11 items-center justify-center rounded-full hover:bg-paper"
      >
        <X aria-hidden className="size-4" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
}
