"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sec_notifications } from "@/messages/sections/notifications";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications;

/** "Tout marquer comme lu" of the /notifications page: the RLS lets the account set read_at on its own rows only. */
export function MarkAllRead() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    setBusy(true);
    const { error } = await createSupabaseBrowserClient()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    setBusy(false);
    setFailed(Boolean(error));
    if (!error) router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-3 self-end">
      {failed && (
        <p role="alert" className="text-sm text-danger">
          {t.error}
        </p>
      )}
      <Button variant="secondary" size="sm" loading={busy} onClick={() => void run()}>
        {t.markAll}
      </Button>
    </div>
  );
}
