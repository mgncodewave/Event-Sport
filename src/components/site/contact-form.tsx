"use client";

import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { officialContact } from "@/config/contact";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

const t = messages.home.contact;
const fieldClass =
  "w-full rounded-field border border-white/25 bg-white/10 px-4 py-3 text-white placeholder:text-white/85 focus:border-lime";

/**
 * Contact form: nothing is stored on our side. The request opens WhatsApp (the club's fastest channel) with the
 * message written out, then the visitor lands on the thank-you page. Without JavaScript, the form posts nowhere
 * harmful: the WhatsApp link and the phone number stay visible next to it.
 */
export function ContactForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<{ name?: string; message?: string }>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "")
      .trim()
      .slice(0, 60);
    const topic = String(data.get("topic") ?? t.topics[0]);
    const message = String(data.get("message") ?? "")
      .trim()
      .slice(0, 800);
    const next = {
      name: name.length < 2 ? t.errors.name : undefined,
      message: message.length < 10 ? t.errors.message : undefined,
    };
    setErrors(next);
    if (next.name || next.message) return;
    const url = `https://wa.me/${officialContact.whatsappDigits}?text=${encodeURIComponent(t.whatsappText(name, topic, message))}`;
    window.open(url, "_blank", "noopener,noreferrer");
    router.push("/merci");
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 font-medium">
          {t.name}
          <input
            name="name"
            autoComplete="given-name"
            required
            maxLength={60}
            aria-invalid={Boolean(errors.name) || undefined}
            aria-describedby={errors.name ? "contact-name-error" : undefined}
            className={fieldClass}
          />
          {errors.name && (
            <span id="contact-name-error" className="text-sm font-bold text-coral">
              {errors.name}
            </span>
          )}
        </label>
        <label className="flex flex-col gap-1.5 font-medium">
          {t.topic}
          <select name="topic" className={`${fieldClass} min-h-12 [&>option]:text-ink`}>
            {t.topics.map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5 font-medium">
        {t.message}
        <textarea
          name="message"
          rows={4}
          required
          maxLength={800}
          aria-invalid={Boolean(errors.message) || undefined}
          aria-describedby={`contact-message-hint${errors.message ? " contact-message-error" : ""}`}
          className={fieldClass}
        />
        <span id="contact-message-hint" className="text-sm font-normal text-white/85">
          {t.messageHint}
        </span>
        {errors.message && (
          <span id="contact-message-error" className="text-sm font-bold text-coral">
            {errors.message}
          </span>
        )}
      </label>
      <Button type="submit" size="lg" className="self-stretch sm:self-start">
        <Send aria-hidden className="size-5" />
        {t.submit}
      </Button>
    </form>
  );
}
