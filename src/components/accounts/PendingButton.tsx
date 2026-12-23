"use client";
import { useFormStatus } from "react-dom";

/** A form's button that shows it was pressed, and can't be pressed twice, while the server answers (round 1625). */
export default function PendingButton({ className = "", ...props }: React.ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return <button {...props} disabled={pending} className={`${className} disabled:opacity-60`} />;
}
