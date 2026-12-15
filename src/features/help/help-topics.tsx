import { Lightbulb } from "lucide-react";
import { Card } from "@/components/ui/layout";
import { officialContact } from "@/config/contact";
import { sec_help, type HelpTopic } from "@/messages/sections/help";

const t = sec_help;

/**
 * Help center body: a table of contents, then one card per feature with its steps. Plain anchors (no script), so a
 * "#topic" link from any page lands on the right card, also offline once the page is cached.
 */
export function HelpTopics({ topics }: { topics: readonly HelpTopic[] }) {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <nav aria-labelledby="aide-sommaire" id="sommaire">
        <Card>
          <h2 id="aide-sommaire" className="font-display text-lg font-bold">
            {t.contents}
          </h2>
          <ol className="mt-3 grid gap-1 sm:grid-cols-2">
            {topics.map((topic, index) => (
              <li key={topic.id}>
                <a
                  href={`#${topic.id}`}
                  className="inline-flex min-h-11 items-center gap-3 underline-offset-4 hover:underline"
                >
                  <span aria-hidden className="num-display w-6 text-right text-muted">
                    {index + 1}
                  </span>
                  {topic.title}
                </a>
              </li>
            ))}
          </ol>
        </Card>
      </nav>
      {topics.map((topic, index) => (
        <section key={topic.id} id={topic.id} aria-labelledby={`${topic.id}-titre`} className="scroll-mt-6">
          <Card>
            <h2 id={`${topic.id}-titre`} className="font-display text-xl font-bold break-words">
              <span className="text-muted">{index + 1}. </span>
              {topic.title}
            </h2>
            <p className="mt-2 max-w-prose text-muted">{topic.summary}</p>
            <h3 className="sr-only">{t.stepsLabel}</h3>
            <ol className="mt-4 flex max-w-prose list-decimal flex-col gap-2 pl-6 marker:font-bold">
              {topic.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {topic.tip ? (
              <p className="mt-4 flex max-w-prose gap-2 rounded-xl border border-line p-3">
                <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong>{t.tipLabel} : </strong>
                  {topic.tip}
                </span>
              </p>
            ) : null}
            <a href="#sommaire" className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
              {t.backToTop}
            </a>
          </Card>
        </section>
      ))}
      <p>
        {t.stillStuck}{" "}
        <a href={`tel:${officialContact.phoneE164}`} className="font-bold underline underline-offset-4">
          {officialContact.phoneDisplay}
        </a>
      </p>
    </div>
  );
}
