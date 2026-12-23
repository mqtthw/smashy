import type { ComponentProps, ReactNode } from "react";
import Icon from "@/components/ui/Icon";

/** A quiet "nothing here" inside a page that already has its own title: one mark and the sentence. Look: look/social.css. */
export default function EmptyNote({ icon, children }: { icon: ComponentProps<typeof Icon>["name"]; children: ReactNode }) {
  return (
    <div className="empty-note">
      <span className="empty-note-mark" aria-hidden="true"><Icon name={icon} /></span>
      <p>{children}</p>
    </div>
  );
}
