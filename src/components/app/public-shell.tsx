import type { ComponentProps } from "react";
import { PageShell } from "@/components/app/page-shell";
import { PublicFooter } from "@/components/app/public-footer";
import { PublicHeader } from "@/components/app/public-header";
import type { PublicSection } from "@/components/app/public-nav";

type Props = Omit<ComponentProps<typeof PageShell>, "header" | "footer"> & { current: PublicSection };

/** Frame of the public pages (events, event, legal): public header, title band, paper, public footer. */
export function PublicShell({ current, width = "wide", ...props }: Props) {
  return (
    <PageShell
      {...props}
      width={width}
      // The header always spans the full width, whatever the (narrower) reading column of the page.
      header={<PublicHeader current={current} />}
      footer={<PublicFooter />}
    />
  );
}
