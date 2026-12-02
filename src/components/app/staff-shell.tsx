import type { ComponentProps } from "react";
import { PageShell } from "@/components/app/page-shell";

/** Frame of the back-office pages: the shared page shell at back-office width. */
export function StaffShell(props: Omit<ComponentProps<typeof PageShell>, "width">) {
  return <PageShell width="wide" {...props} />;
}
