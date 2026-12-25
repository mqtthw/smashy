import { describe, expect, it, vi } from "vitest";
import { onlyWhenClosed } from "@/lib/useModalDialog";

describe("a full window's close event", () => {
  it("counts only while the window is still closed", () => {
    const onClose = vi.fn();
    onlyWhenClosed(onClose)({ currentTarget: { open: true } }); // reopened before the event arrived
    expect(onClose).not.toHaveBeenCalled();
    onlyWhenClosed(onClose)({ currentTarget: { open: false } });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
