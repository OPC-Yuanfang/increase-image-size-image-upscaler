"use client";

// Contact: the one thing this page owes the visitor is a working way to reach
// the operator. The form is the page's centre: name, email, subject, message,
// a status line that says whether the message was stored.

import { useState, type FormEvent } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { SectionBody, Prose, type SectionsProps } from "./Sections";
import type { NativeRouteProps } from "./registry";

type SendState = "idle" | "sending" | "stored" | "failed";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const [state, setState] = useState<SendState>("idle");
  const [status, setStatus] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setState("sending");
    setStatus("");
    try {
      const data = new FormData(form);
      // The page the visitor wrote from, so the stored row names /contact/
      // and not this endpoint.
      data.set("page", window.location.pathname);
      const answer = await fetch("/api/_site/contact", {
        method: "POST",
        body: data,
      });
      const body = (await answer.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (answer.ok && body.ok) {
        setState("stored");
        setStatus("Message stored. We reply to the address you gave.");
        form.reset();
      } else {
        setState("failed");
        setStatus(body.error ?? "The message could not be stored. Please try again.");
      }
    } catch {
      setState("failed");
      setStatus("The message could not be sent. Check your connection and try again.");
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <article className="doc">
          <h1>{content.h1}</h1>
          <p className="signin-note">Google sign-in is not set up on this site yet; this form reaches the operator directly.</p>
          <Prose text={content.heroText ?? ""} />
          {config.contactEmail ? (
            <p className="contact-email">
              Prefer email? Write to <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a> — the form below reaches the same mailbox.
            </p>
          ) : null}
          <form className="contact-form" data-shipsite-contact onSubmit={send} noValidate>
            <label htmlFor="contact-name">Name</label>
            <input id="contact-name" name="name" type="text" autoComplete="name" />
            <label htmlFor="contact-email">Email</label>
            <input id="contact-email" name="email" type="email" autoComplete="email" required />
            <label htmlFor="contact-subject">Subject</label>
            <input id="contact-subject" name="subject" type="text" />
            <label htmlFor="contact-message">Message</label>
            <textarea id="contact-message" name="message" rows={6} required />
            <button type="submit" className="form-submit" disabled={state === "sending"} aria-busy={state === "sending"}>
              {state === "sending" ? "Sending…" : "Send message"}
            </button>
            <p data-shipsite-status role="status" aria-live="polite" className={state === "failed" ? "contact-status is-error" : "contact-status"}>
              {status}
            </p>
          </form>
          {(content.sections ?? []).map((section) => (
            <section key={section.id} id={section.id} className="doc-section">
              <h2>{section.title}</h2>
              <SectionBody sections={content.sections ?? []} single={section} />
            </section>
          ))}
          {content.dateModified ? (
            <p className="updated-note">
              Last updated{" "}
              <time dateTime={content.dateModified}>
                {new Date(`${content.dateModified}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}
              </time>
            </p>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
