// A page's "More" menu (round 1312, docs/ui-ux-overhaul-plan.md): the side doors that used to be a row of chips
// under the title, behind one button on the title's row. Give it links as children; it goes in PageHeader's
// `action`. Opens by pointing, tabbing or tapping (the shared Pop card).
import Icon from "@/components/ui/Icon";
import type { ReactNode } from "react";
import { T } from "@/lib/i18n/client";
import Pop from "./Pop";

export default function PageMore({ children }: { children: ReactNode }) {
  return (
    <Pop buttonClass="btn btn-sm btn-outline" button={<><T k="ui.more.title" /> <span aria-hidden="true"><Icon name="chevronDown" /></span></>}>
      <span className="pop-menu">{children}</span>
    </Pop>
  );
}
