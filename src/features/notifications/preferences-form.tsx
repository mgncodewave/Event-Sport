"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Card } from "@/components/ui/layout";
import { apiPost } from "@/lib/api/client";
import { sec_notifications } from "@/messages/sections/notifications";
import { mandatoryCategories, type NotificationCategory } from "./categories";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications.preferences;

export interface PreferenceRow {
  category: NotificationCategory;
  inApp: boolean;
  email: boolean;
}

type Status = "idle" | "saving" | "saved" | "error" | "offline";

export function PreferencesForm({ initial }: { initial: PreferenceRow[] }) {
  const [rows, setRows] = useState(initial);
  const [status, setStatus] = useState<Status>("idle");
  const set = (category: NotificationCategory, field: "inApp" | "email", value: boolean) => {
    setRows((current) => current.map((row) => (row.category === category ? { ...row, [field]: value } : row)));
    setStatus("idle");
  };
  const save = async () => {
    setStatus("saving");
    const result = await apiPost<{ saved: boolean }>("/api/account/notifications", { preferences: rows });
    setStatus(result.ok ? "saved" : result.offline ? "offline" : "error");
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {rows.map((row) => {
        const labels = t.categories[row.category];
        const locked = mandatoryCategories.includes(row.category);
        return (
          <Card key={row.category} className="flex flex-col gap-2">
            <fieldset className="flex flex-col gap-1">
              <legend className="h-sub">{labels.label}</legend>
              <p className="text-sm text-muted">{locked ? `${labels.hint} ${t.mandatory}` : labels.hint}</p>
              <div className="mt-1 flex flex-wrap gap-x-8">
                <Checkbox
                  label={t.inApp}
                  checked={locked || row.inApp}
                  disabled={locked}
                  onCheckedChange={(value) => set(row.category, "inApp", value === true)}
                />
                <Checkbox
                  label={t.email}
                  checked={locked || row.email}
                  disabled={locked}
                  onCheckedChange={(value) => set(row.category, "email", value === true)}
                />
              </div>
            </fieldset>
          </Card>
        );
      })}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={status === "saving"}>
          {t.save}
        </Button>
        <p aria-live="polite" className={status === "saved" ? "text-green-ink" : "text-danger"}>
          {status === "saved" ? t.saved : status === "error" ? t.error : status === "offline" ? t.offline : ""}
        </p>
      </div>
    </form>
  );
}
