"use client";

import { useState, type ComponentProps, type SubmitEvent } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function validationMessage(field: Field) {
  const { validity } = field;
  const label = field.getAttribute("aria-label") ?? field.labels?.[0]?.textContent?.trim();
  if (validity.customError) return field.validationMessage;
  if (validity.valueMissing) return field instanceof HTMLInputElement && field.type === "checkbox"
    ? "Confirm the required checkbox to continue."
    : label ? label + " is required." : "Complete the required field.";
  if (validity.typeMismatch) return field.type === "email" ? "Enter a valid email address." : "Enter a valid value.";
  if (validity.tooShort) return "Enter at least " + (field as HTMLInputElement).minLength + " characters.";
  if (validity.patternMismatch) return label ? "Check the format for " + label + "." : "Check the field format.";
  return label ? "Check the value for " + label + "." : "Check the value you entered.";
}

export function Form({ children, onSubmit, onChange, ...props }: ComponentProps<"form">) {
  const [error, setError] = useState("");

  function submit(event: SubmitEvent<HTMLFormElement>) {
    const invalid = Array.from(event.currentTarget.elements).find((element): element is Field =>
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
      && element.willValidate && !element.validity.valid);
    if (invalid) {
      event.preventDefault();
      setError(validationMessage(invalid));
      invalid.focus();
      return;
    }
    setError("");
    onSubmit?.(event);
  }

  return <form {...props} noValidate onSubmit={submit} onChange={(event) => {
    if (error) setError("");
    onChange?.(event);
  }}>
    {children}
    {error && <p role="alert" className="basis-full text-sm text-destructive">{error}</p>}
  </form>;
}
