"use client";
// The practice board (Matthew 2026-12-10: "more like a canvas, very free form … basically like a chalkboard"): draw in
// chalk, write, and pin notes, goals and Melee stages anywhere on one big board that zooms and scrolls. Saved with the
// rest of the practice plan (lib/practiceBoard.ts keeps it within its space).
// Round 1338 (Matthew: "express themselves through drawings, create flowcharts, and be able to easily share"): any
// colour, a highlighter and stickers; flowchart shapes joined by arrows that follow them; the board as a picture or a link.
import Icon, { type IconName } from "@/components/ui/Icon";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { cleanGoal, LIMITS, newId } from "@/lib/practice";
import { BOARD, BOARD_STAGES, boardFull, boardId, changeBoard, changeList, CHALK, cleanBoard, decodeBoard, encodeBoard, freshIds, ink, inkOn, linkLine, linkStroke, paper, SHAPES, shapeHeight, shareable, simplify, skillMap, stagePicture, STICKER_GAMES, stickerCostumes, stickerIcon, STICKERS, strokeNear, strokePath, WIDTHS, type Board, type BoardItem, type Ink, type Rect, type ShapeKind, type Stroke, type StrokeKind } from "@/lib/practiceBoard";
import { boardPicture, canvasBlob, stickerPictures } from "@/lib/practiceBoardImage";
import { CHARACTERS } from "@/lib/characters";
import { GAMES, type GameKey } from "@/lib/games";
import { pixelArtIcon } from "@/lib/mainBadge";
import { MELEE_LESSON_TOPICS } from "@/lib/meleeLessonTopics";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import type { PracticeDoc } from "@/lib/practice";
import { PracticeLink } from "./shared";

type Tool = "select" | StrokeKind | "text" | "note" | "link" | "eraser";
const free = (k: string) => k === "pen" || k === "hi";
const TOOLS: { k: Tool; icon: IconName; key: string; label: MessageKey }[] = [
  { k: "select", icon: "cursor", key: "v", label: "practice.board.tool.select" },
  { k: "pen", icon: "edit", key: "p", label: "practice.board.tool.pen" },
  { k: "hi", icon: "highlighter", key: "h", label: "practice.board.tool.hi" },
  { k: "line", icon: "line", key: "l", label: "practice.board.tool.line" },
  { k: "arrow", icon: "external", key: "a", label: "practice.board.tool.arrow" },
  { k: "box", icon: "box", key: "b", label: "practice.board.tool.box" },
  { k: "ring", icon: "ring", key: "o", label: "practice.board.tool.ring" },
  { k: "text", icon: "type", key: "t", label: "practice.board.tool.text" },
  { k: "note", icon: "note", key: "n", label: "practice.board.tool.note" },
  { k: "link", icon: "curve", key: "c", label: "practice.board.tool.link" },
  { k: "eraser", icon: "eraser", key: "e", label: "practice.board.tool.eraser" },
];
const COLOUR_NAMES: MessageKey[] = ["practice.board.c.white", "practice.board.c.yellow", "practice.board.c.pink", "practice.board.c.blue", "practice.board.c.green", "practice.board.c.orange", "practice.board.c.red", "practice.board.c.purple"];
const SHAPE_NAMES: Record<ShapeKind, MessageKey> = { rect: "practice.board.shape.rect", round: "practice.board.shape.round", diamond: "practice.board.shape.diamond", oval: "practice.board.shape.oval" };
const SHAPE_ICONS: Record<ShapeKind, IconName> = { rect: "box", round: "plate", diamond: "diamond", oval: "ring" };
const EDITABLE = ["note", "text", "shape"];
const SIZE_NAMES: MessageKey[] = ["practice.board.size.thin", "practice.board.size.medium", "practice.board.size.thick"];
const ZOOM_KEY = "smashy.practice.boardZoom";
const ZOOMS = [0.25, 0.35, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 2];
/** On a phone these stay in the first row; the rest open with "+" (round 1625: four rows of tools hid the board). */
const CORE: Tool[] = ["select", "pen", "text", "note", "eraser"];
/** One change to the board. Undo takes back just that, so what another device added meanwhile stays. */
type Change = { from: Board; to: Board };
/** Undo, kept while the player looks at another tab (round 1625): used again only if the board is still the same. */
let keptUndo: { owner: string | null; board: Board; past: Change[]; next: Change[] } | null = null;
/** A small tilt for each note, from its id, so pinned notes look pinned. */
const tilt = (id: string) => ((id.charCodeAt(0) + id.charCodeAt(id.length - 1)) % 5) - 2;

export default function BoardTab({ onStart }: { onStart: () => void }) {
  const t = useT();
  const p = usePractice();
  const board = p.doc.board;
  const [tool, setTool] = useState<Tool>("select");
  const [colour, setColour] = useState<Ink>(0);
  const [size, setSize] = useState<1 | 2 | 3>(2);
  const [iconGame, setIconGame] = useState<GameKey>("melee");
  // The character whose costumes the Stickers menu is showing, if one was pressed.
  const [iconChar, setIconChar] = useState<string | null>(null);
  const [zoom, setZoomState] = useState(0.6);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draft, setDraftState] = useState<Stroke | null>(null);
  // The same, readable at once when the pointer lifts (the screen may not have caught up with the last movement yet).
  const draftNow = useRef<Stroke | null>(null);
  const setDraft = (d: Stroke | null) => {
    draftNow.current = d;
    setDraftState(d);
  };
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const [moving, setMovingState] = useState<{ id: string; x: number; y: number; w: number } | null>(null);
  const movingNow = useRef<{ id: string; x: number; y: number; w: number } | null>(null);
  const setMoving = (m: { id: string; x: number; y: number; w: number } | null) => {
    movingNow.current = m;
    setMovingState(m);
  };
  const [msg, setMsg] = useState<MessageKey | null>(null);
  const [said, setSaid] = useState<MessageKey | null>(null);
  const [full, setFull] = useState(false);
  const [menu, setMenu] = useState<"goal" | "stage" | "shape" | "sticker" | "share" | null>(null);
  // How tall each pinned thing is on screen (its words decide), so connecting arrows can meet its edge.
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [linkDraft, setLinkDraftState] = useState<{ from: string; x: number; y: number } | null>(null);
  const linkNow = useRef<{ from: string; x: number; y: number } | null>(null);
  const setLinkDraft = (l: { from: string; x: number; y: number } | null) => {
    linkNow.current = l;
    setLinkDraftState(l);
  };
  const tinting = useRef<string | null>(null);
  const [newGoal, setNewGoal] = useState("");
  const [hist, setHist] = useState<{ past: Change[]; next: Change[] }>(() => (keptUndo && keptUndo.owner === p.userId && JSON.stringify(keptUndo.board) === JSON.stringify(board) ? { past: keptUndo.past, next: keptUndo.next } : { past: [], next: [] }));
  useEffect(() => {
    keptUndo = { owner: p.userId, board, past: hist.past, next: hist.next };
  }, [p.userId, board, hist]);
  // Phones: the tools that aren't in the first row, open or not.
  const [more, setMore] = useState(false);
  // The thing just pinned, which lands with a small bump.
  const [placed, setPlaced] = useState<string | null>(null);
  const nudged = useRef({ id: "", at: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const action = useRef<
    | { kind: "draw"; pointer: number }
    | { kind: "erase"; pointer: number; x: number; y: number; gone: Set<string> }
    | { kind: "pan"; pointer: number; cx: number; cy: number; sl: number; st: number }
    | { kind: "link"; pointer: number; from: string }
    | { kind: "move" | "size"; pointer: number; id: string; bx: number; by: number; x: number; y: number; w: number; moved: boolean; wasSelected: boolean }
    | null
  >(null);
  const anchor = useRef<{ bx: number; by: number; vx: number; vy: number } | null>(null);

  // The zoom last used here.
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(ZOOM_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device after the static page loads
    if (ZOOMS.includes(saved)) setZoomState(saved);
  }, []);

  /** Changes the zoom keeping the point (vx, vy) of the view (its middle by default) where it is. */
  const setZoom = useCallback((z: number, vx?: number, vy?: number) => {
    const v = viewRef.current;
    if (!v) return;
    const [px, py] = [vx ?? v.clientWidth / 2, vy ?? v.clientHeight / 2];
    setZoomState((old) => {
      anchor.current = { bx: (v.scrollLeft + px) / old, by: (v.scrollTop + py) / old, vx: px, vy: py };
      return z;
    });
    try {
      window.localStorage.setItem(ZOOM_KEY, String(z));
    } catch {
      /* not kept */
    }
  }, []);
  useLayoutEffect(() => {
    const v = viewRef.current;
    const a = anchor.current;
    if (!v || !a) return;
    anchor.current = null;
    v.scrollLeft = a.bx * zoom - a.vx;
    v.scrollTop = a.by * zoom - a.vy;
  }, [zoom]);
  const step = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.001);
    setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? ZOOMS.length - 1 : i) + dir))]);
  };
  const fit = () => {
    const v = viewRef.current;
    if (!v) return;
    setZoomState(Math.min(v.clientWidth / BOARD.w, v.clientHeight / BOARD.h));
    v.scrollLeft = 0;
    v.scrollTop = 0;
  };

  // Ctrl + wheel (and a trackpad pinch) zooms around the pointer.
  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = v.getBoundingClientRect();
      const i = ZOOMS.findIndex((z) => z >= zoom - 0.001);
      const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + (e.deltaY < 0 ? 1 : -1)))];
      if (next !== zoom) setZoom(next, e.clientX - r.left, e.clientY - r.top);
    };
    v.addEventListener("wheel", onWheel, { passive: false });
    return () => v.removeEventListener("wheel", onWheel);
  }, [zoom, setZoom]);

  useEffect(() => {
    const onFull = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", onFull);
    return () => document.removeEventListener("fullscreenchange", onFull);
  }, []);

  const planGoals = p.doc.goals;
  /** Changes the board (and the goals, when pinning a new one), remembering the change for undo. */
  const commit = useCallback(
    (next: Board, goals?: PracticeDoc["goals"]) => {
      setHist((h) => ({ past: [...h.past.slice(-59), { from: board, to: cleanBoard(next) }], next: [] }));
      updateDoc((d) => ({ ...d, board: changeBoard(board, next, d.board), goals: goals ? changeList(planGoals, goals, d.goals) : d.goals }));
    },
    [board, planGoals],
  );
  /** More of the change just made (a held arrow key, the color wheel): one thing to undo. */
  const addToLast = (more: (items: BoardItem[]) => BoardItem[]) => {
    setHist((h) => {
      const last = h.past.at(-1);
      return last ? { ...h, past: [...h.past.slice(0, -1), { ...last, to: { ...last.to, items: more(last.to.items) } }] } : h;
    });
    updateDoc((d) => ({ ...d, board: { ...d.board, items: more(d.board.items) } }));
  };
  const undo = useCallback(() => {
    const last = hist.past[hist.past.length - 1];
    if (!last) return;
    nudged.current.id = ""; // the next arrow press is a new change
    setHist({ past: hist.past.slice(0, -1), next: [...hist.next, last] });
    updateDoc((d) => ({ ...d, board: changeBoard(last.to, last.from, d.board) }));
  }, [hist]);
  const redo = useCallback(() => {
    const next = hist.next[hist.next.length - 1];
    if (!next) return;
    nudged.current.id = "";
    setHist({ past: [...hist.past, next], next: hist.next.slice(0, -1) });
    updateDoc((d) => ({ ...d, board: changeBoard(next.from, next.to, d.board) }));
  }, [hist]);
  const remove = useCallback(
    (id: string) => {
      commit({ ...board, items: board.items.filter((x) => x.id !== id), links: board.links.filter((l) => l.a !== id && l.b !== id) });
      setSelected(null);
      setEditing(null);
    },
    [board, commit],
  );
  const patch = (id: string, change: Partial<BoardItem>) => commit({ ...board, items: board.items.map((x) => (x.id === id ? { ...x, ...change } : x)) });

  /** The middle of what's on screen, in board units. */
  const middle = (): [number, number] => {
    const v = viewRef.current;
    if (!v) return [400, 300];
    return [Math.round((v.scrollLeft + v.clientWidth / 2) / zoom), Math.round((v.scrollTop + v.clientHeight / 2) / zoom)];
  };
  const place = (item: Omit<BoardItem, "id" | "x" | "y">, at?: [number, number], goals?: PracticeDoc["goals"]): string | null => {
    if (board.items.length >= BOARD.items) {
      setMsg("practice.board.itemsFull");
      return null;
    }
    const [mx, my] = at ?? middle();
    const id = boardId();
    let x = Math.round(Math.max(0, Math.min(BOARD.w - item.w, mx - (at ? 0 : item.w / 2))));
    let y = Math.round(Math.max(0, Math.min(BOARD.h - 60, my - (at ? 0 : 60))));
    // Not exactly on top of the last thing put there.
    while (board.items.some((o) => Math.abs(o.x - x) < 12 && Math.abs(o.y - y) < 12) && x < BOARD.w - item.w - 36 && y < BOARD.h - 96) {
      x += 36;
      y += 36;
    }
    commit({ ...board, items: [...board.items, { ...item, id, x, y }] }, goals);
    setSelected(id);
    setPlaced(id);
    setMore(false);
    setMsg(null);
    return id;
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- on purpose after every draw: heights follow the words
  useLayoutEffect(() => {
    const next: Record<string, number> = {};
    surfaceRef.current?.querySelectorAll<HTMLElement>("[data-bid]").forEach((el) => {
      next[el.dataset.bid!] = el.offsetHeight;
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measured from the page after it's laid out; unchanged heights keep the old object, so this settles at once
    setHeights((old) => {
      const keys = Object.keys(next);
      return keys.length === Object.keys(old).length && keys.every((k) => old[k] === next[k]) ? old : next;
    });
  });
  /** Where a pinned thing is right now (mid-drag included). */
  const rectOf = (it: BoardItem): Rect => {
    const m = moving?.id === it.id ? moving : null;
    const w = m?.w ?? it.w;
    return { x: m?.x ?? it.x, y: m?.y ?? it.y, w, h: it.k === "shape" ? shapeHeight({ w, s: it.s }) : heights[it.id] ?? 80, s: it.k === "shape" ? it.s : undefined };
  };
  /** The thing under a point: notes and shapes before the stages they lie on. */
  const itemAt = (x: number, y: number): BoardItem | null => {
    const hit = (it: BoardItem) => {
      const r = rectOf(it);
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    };
    const top = [...board.items].reverse();
    return top.find((it) => it.k !== "stage" && hit(it)) ?? top.find((it) => it.k === "stage" && hit(it)) ?? null;
  };
  const linkLines = board.links.flatMap((l) => {
    const [a, b] = [board.items.find((x) => x.id === l.a), board.items.find((x) => x.id === l.b)];
    const line = a && b ? linkLine(rectOf(a), rectOf(b)) : null;
    return line ? [linkStroke(l, line)] : [];
  });

  /** A flowchart shape in the middle of the screen, ready to type in. */
  const addShape = (s: ShapeKind) => {
    const id = place({ k: "shape", w: 260, c: colour, text: "", s });
    if (id) {
      setEditing(id);
      setDraftText("");
    }
    setMenu(null);
    setTool("select");
  };
  /** The skill map: the lesson topics as shapes around the middle of the screen, for the player to color. */
  const addMap = () => {
    setMenu(null);
    setTool("select");
    const next = skillMap(board, { middle: "Melee", areas: MELEE_LESSON_TOPICS.map((x) => t(x.title)), legend: [t("practice.board.map.now"), t("practice.board.map.later"), t("practice.board.map.ok")] }, middle());
    if (!next) return setMsg("practice.board.map.full");
    setMore(false);
    commit(next);
    setSelected(null);
    setMsg("practice.board.map.hint");
  };
  /** The next step of a flowchart: the same shape below (or beside, at the bottom edge), joined by an arrow. */
  const nextStep = (from: BoardItem) => {
    if (board.items.length >= BOARD.items) return setMsg("practice.board.itemsFull");
    const r = rectOf(from);
    const below = r.y + r.h * 2 + 70 <= BOARD.h;
    const id = boardId();
    const item: BoardItem = { id, k: "shape", s: from.s ?? "rect", w: from.w, c: from.c, text: "", x: below ? from.x : Math.min(BOARD.w - from.w, from.x + from.w + 90), y: below ? r.y + r.h + 70 : from.y };
    commit({ ...board, items: [...board.items, item], links: [...board.links, { id: boardId(), a: from.id, b: id, c: from.c }].slice(-BOARD.links) });
    setSelected(id);
    setEditing(id);
    setDraftText("");
    setMsg(null);
  };

  const startEdit = (it: BoardItem) => {
    if (!EDITABLE.includes(it.k)) return;
    setSelected(it.id);
    setEditing(it.id);
    setDraftText(it.text);
  };
  const endEdit = () => {
    if (!editing) return;
    const it = board.items.find((x) => x.id === editing);
    setEditing(null);
    if (!it) return;
    const text = draftText.slice(0, BOARD.text);
    if (!text.trim() && it.k !== "shape") remove(it.id);
    else if (text !== it.text) patch(it.id, { text });
  };

  // Words being typed are kept when the page is hidden or closed (round 1625): a phone may never come back to it.
  useEffect(() => {
    if (!editing) return;
    const keep = () => {
      if (document.visibilityState !== "hidden") return;
      const text = draftText.slice(0, BOARD.text);
      if (!text.trim() || !board.items.some((x) => x.id === editing && x.text !== text)) return;
      // Remembered, so undo takes back these words, not the change before them too.
      commit({ ...board, items: board.items.map((x) => (x.id === editing ? { ...x, text } : x)) });
    };
    document.addEventListener("visibilitychange", keep);
    return () => document.removeEventListener("visibilitychange", keep);
  }, [editing, draftText, board, commit]);

  // An open menu closes when anything else is pressed (round 1625), not only the board.
  useEffect(() => {
    if (!menu) return;
    const onPress = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-board-menu]")) setMenu(null);
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [menu]);

  /** Moves a pinned thing with the arrow keys; a run of presses is one change to undo. */
  const nudge = (id: string, dx: number, dy: number) => {
    const shift = (items: BoardItem[]) => items.map((x) => (x.id === id ? { ...x, x: Math.max(0, Math.min(BOARD.w - 40, x.x + dx)), y: Math.max(0, Math.min(BOARD.h - 40, x.y + dy)) } : x));
    const now = performance.now();
    const same = nudged.current.id === id && now - nudged.current.at < 1000;
    nudged.current = { id, at: now };
    if (same) addToLast(shift);
    else commit({ ...board, items: shift(board.items) });
  };

  // Keys: tools by letter, undo and redo, Delete removes what's picked, Escape lets go.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // Escape in an open menu closes just that, and goes back to its button.
      if (e.key === "Escape" && menu) {
        e.preventDefault();
        el?.closest("[data-board-menu]")?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
        setMenu(null);
        return;
      }
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey) return;
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        remove(selected);
        viewRef.current?.focus({ preventScroll: true }); // the thing that had the focus is gone
        return;
      }
      if (e.key === "Escape") {
        setSelected(null);
        setTool("select");
        setMenu(null);
        return;
      }
      const hit = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (hit) {
        // Before the site's own shortcuts (N is "new post" elsewhere): on the board a letter picks a tool.
        e.stopPropagation();
        setTool(hit.k);
        if (hit.k !== "select") setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [selected, menu, undo, redo, remove]);

  const toBoard = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = surfaceRef.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(BOARD.w, (e.clientX - r.left) / zoom)), Math.max(0, Math.min(BOARD.h, (e.clientY - r.top) / zoom))];
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (action.current || e.button > 0) return;
    setMenu(null); // (words being edited are kept by the box losing the cursor)
    const [x, y] = toBoard(e);
    if (tool === "select") {
      setSelected(null);
      // A mouse drags the board around; a finger scrolls it as usual.
      if (e.pointerType === "mouse" && viewRef.current) {
        e.currentTarget.setPointerCapture(e.pointerId);
        action.current = { kind: "pan", pointer: e.pointerId, cx: e.clientX, cy: e.clientY, sl: viewRef.current.scrollLeft, st: viewRef.current.scrollTop };
      }
      return;
    }
    if (tool === "text" || tool === "note") return; // placed when the click finishes (onPlace), so the new box keeps the cursor
    if (tool === "link") {
      // Drag from one pinned thing to another to join them with an arrow.
      const from = itemAt(x, y);
      if (!from) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      action.current = { kind: "link", pointer: e.pointerId, from: from.id };
      setLinkDraft({ from: from.id, x, y });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelected(null);
    if (tool === "eraser") {
      action.current = { kind: "erase", pointer: e.pointerId, x, y, gone: new Set() };
      eraseAt(x, y, action.current.gone);
      return;
    }
    action.current = { kind: "draw", pointer: e.pointerId };
    const pt = [Math.round(x), Math.round(y)];
    setDraft({ id: boardId(), k: tool, c: colour, w: size, p: free(tool) ? pt : [...pt, ...pt] });
  };

  /** A click with the note or write tool puts one there, ready to type in. */
  const onPlace = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== "text" && tool !== "note") return;
    const id = place(tool === "note" ? { k: "note", w: 240, c: colour === 0 ? 1 : colour, text: "" } : { k: "text", w: 360, c: colour, text: "" }, toBoard(e));
    if (id) {
      setEditing(id);
      setDraftText("");
    }
    setTool("select");
  };

  const eraseAt = (x: number, y: number, gone: Set<string>) => {
    const r = 10 / Math.max(zoom, 0.25);
    let hit = false;
    for (const s of board.strokes) {
      if (gone.has(s.id) || !strokeNear(s, x, y, r)) continue;
      gone.add(s.id);
      hit = true;
    }
    for (const s of linkLines) {
      if (gone.has(s.id) || !strokeNear(s, x, y, r)) continue;
      gone.add(s.id);
      hit = true;
    }
    if (hit) setErasing(new Set(gone));
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = action.current;
    if (!a || a.pointer !== e.pointerId) return;
    if (a.kind === "pan") {
      const v = viewRef.current!;
      v.scrollLeft = a.sl - (e.clientX - a.cx);
      v.scrollTop = a.st - (e.clientY - a.cy);
      return;
    }
    const [x, y] = toBoard(e);
    if (a.kind === "link") return setLinkDraft({ from: a.from, x, y });
    if (a.kind === "erase") {
      // Every few units along the swipe, so a fast one misses nothing.
      const steps = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / 6));
      for (let i = 1; i <= steps; i++) eraseAt(a.x + ((x - a.x) * i) / steps, a.y + ((y - a.y) * i) / steps, a.gone);
      a.x = x;
      a.y = y;
      return;
    }
    if (a.kind === "draw") {
      const d = draftNow.current;
      if (!d) return;
      if (!free(d.k)) return setDraft({ ...d, p: [d.p[0], d.p[1], Math.round(x), Math.round(y)] });
      const [lx, ly] = [d.p[d.p.length - 2], d.p[d.p.length - 1]];
      if (Math.hypot(x - lx, y - ly) < 2 / zoom || d.p.length >= BOARD.strokePoints * 4) return;
      return setDraft({ ...d, p: [...d.p, Math.round(x), Math.round(y)] });
    }
    const dx = x - a.bx;
    const dy = y - a.by;
    if (!a.moved && Math.hypot(dx, dy) * zoom < 4) return;
    a.moved = true;
    if (a.kind === "move") setMoving({ id: a.id, x: Math.round(Math.max(0, Math.min(BOARD.w - 40, a.x + dx))), y: Math.round(Math.max(0, Math.min(BOARD.h - 40, a.y + dy))), w: a.w });
    else setMoving({ id: a.id, x: a.x, y: a.y, w: Math.round(Math.max(board.items.find((i) => i.id === a.id)?.k === "sticker" ? 40 : BOARD.minW, Math.min(BOARD.maxW, a.w + dx))) });
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = action.current;
    if (!a || a.pointer !== e.pointerId) return;
    action.current = null;
    if (a.kind === "link") {
      const l = linkNow.current;
      setLinkDraft(null);
      const to = l ? itemAt(l.x, l.y) : null;
      if (!to || to.id === a.from || board.links.some((x) => x.a === a.from && x.b === to.id)) return;
      if (board.links.length >= BOARD.links) return setMsg("practice.board.linksFull");
      setMsg(null);
      commit({ ...board, links: [...board.links, { id: boardId(), a: a.from, b: to.id, c: colour }] });
      return;
    }
    if (a.kind === "erase") {
      if (a.gone.size) commit({ ...board, strokes: board.strokes.filter((s) => !a.gone.has(s.id)), links: board.links.filter((l) => !a.gone.has(l.id)) });
      setErasing(new Set());
      return;
    }
    if (a.kind === "draw") {
      const d = draftNow.current;
      setDraft(null);
      if (!d) return;
      const stroke: Stroke = free(d.k) ? { ...d, p: simplify(d.p, d.k === "hi" ? 2.5 : 1.2).slice(0, BOARD.strokePoints * 2) } : d;
      if (!free(d.k) && Math.hypot(d.p[2] - d.p[0], d.p[3] - d.p[1]) < 6) return;
      if (board.strokes.length >= BOARD.strokes || boardFull(board, JSON.stringify(stroke).length + 1)) {
        setMsg("practice.board.full");
        return;
      }
      setMsg(null);
      commit({ ...board, strokes: [...board.strokes, stroke] });
      return;
    }
    if (a.kind === "move" || a.kind === "size") {
      const m = movingNow.current;
      setMoving(null);
      if (a.moved && m) {
        // Moved or resized: it comes to the front.
        const it = board.items.find((x) => x.id === a.id);
        if (it) commit({ ...board, items: [...board.items.filter((x) => x.id !== a.id), { ...it, x: m.x, y: m.y, w: m.w }] });
      } else if (a.wasSelected) {
        const it = board.items.find((x) => x.id === a.id);
        if (it) startEdit(it);
      }
    }
  };

  const onItemDown = (e: React.PointerEvent, it: BoardItem, kind: "move" | "size") => {
    if (tool !== "select" || e.button > 0) return; // drawing tools draw over notes
    e.stopPropagation();
    if (editing === it.id && kind === "move") return;
    setMenu(null);
    const [bx, by] = toBoard(e);
    surfaceRef.current?.setPointerCapture(e.pointerId);
    action.current = { kind, pointer: e.pointerId, id: it.id, bx, by, x: it.x, y: it.y, w: it.w, moved: false, wasSelected: selected === it.id };
    setSelected(it.id);
  };

  const chooseColour = (c: Ink) => {
    setColour(c);
    const it = selected ? board.items.find((x) => x.id === selected) : null;
    if (it && it.c !== c) {
      // Sliding around the colour picker is one change to undo, not hundreds.
      if (typeof c === "string" && tinting.current === it.id) addToLast((items) => items.map((x) => (x.id === it.id ? { ...x, c } : x)));
      else patch(it.id, { c });
      tinting.current = typeof c === "string" ? it.id : null;
    } else if (!it && (tool === "select" || tool === "eraser")) setTool("pen");
  };

  const pictureWords = { stage: (key: string) => t(`practice.board.stage.${key}` as MessageKey), goal: t("practice.board.goal") };
  const say = (key: MessageKey) => {
    setMsg(null);
    setSaid(key);
    setTimeout(() => setSaid((now) => (now === key ? null : now)), 3500);
  };
  const makePicture = async (): Promise<Blob | null> => {
    try {
      return await canvasBlob(boardPicture(board, p.doc.goals, pictureWords, await stickerPictures(board)));
    } catch {
      return null;
    }
  };
  const savePicture = (blob: Blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "smashy-board.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say("practice.board.share.saved");
  };
  /** The board as a picture: "send" opens the phone's share sheet, "copy" puts it on the clipboard, else it's saved. */
  const sharePicture = async (how: "send" | "copy" | "save") => {
    setMenu(null);
    const blob = await makePicture();
    if (!blob) return setMsg("practice.board.share.failed");
    try {
      if (how === "send") {
        const file = new File([blob], "smashy-board.png", { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file] }));
      }
      if (how === "copy" && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return say("practice.board.share.picCopied");
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // they closed the share sheet
    }
    savePicture(blob);
  };
  /** A link that carries the whole board, for someone to open and copy. */
  const shareLink = async () => {
    setMenu(null);
    const code = await encodeBoard(shareable(board, p.doc.goals));
    if (!code || code.length > BOARD.shareChars) return setMsg("practice.board.share.tooBig");
    const url = `${window.location.origin}/practice#b=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      say("practice.board.share.linkCopied");
    } catch {
      window.prompt(t("practice.share.copyHere"), url);
    }
  };
  const canSend = typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function";

  const goals = p.doc.goals;
  const pinned = new Set(board.items.filter((x) => x.k === "goal").map((x) => x.goal));
  const unpinned = goals.filter((g) => !pinned.has(g.id) && !g.done);
  const empty = !board.items.length && !board.strokes.length;
  const pick = selected ? board.items.find((x) => x.id === selected) ?? null : null;
  const shown: Ink = pick ? pick.c : colour;
  const menuBox = "menu-pop pop-panel absolute left-0 top-full z-20 mt-1 flex max-w-[84vw] flex-col p-2";
  const label = (s: string) => <span>{s}</span>;
  const drawing = tool !== "select";
  // Phones (round 1625): two rows that never change height. First the everyday tools, undo and "+"; then the colors
  // while drawing or with something picked, else the zoom. "+" opens the rest under them.
  const palette = drawing || !!pick;
  // "!": look/learn.css sets the keys' and chalks' display and size.
  const row2 = (on: boolean) => (on ? "max-sm:order-3" : "max-sm:hidden!");
  const extra = more ? "max-sm:order-5" : "max-sm:hidden!";
  // Eight chalks and the color wheel share one row of a 320px phone.
  const chalk = "max-sm:mx-1.5! max-sm:w-auto! max-sm:min-w-2 max-sm:max-w-5 max-sm:flex-1";

  const toolBtn = "board-key";
  return (
    <section aria-label={t("practice.board.title")} ref={wrapRef} className={`flex flex-col gap-2 ${full ? "bg-[#151d19] p-3" : ""}`}>
      <SharedBoard
        replaces={!empty}
        words={pictureWords}
        onUse={(b) => {
          commit(freshIds(b));
          setSelected(null);
        }}
      />
      <div className="board-tools relative max-sm:flex-row! max-sm:flex-wrap max-sm:items-center max-sm:gap-1!" role="group" aria-label={t("practice.board.tools")}>
        <div className="flex flex-wrap items-center gap-1 max-sm:contents">
          {TOOLS.map((x) => (
            <button
              key={x.k}
              type="button"
              aria-pressed={tool === x.k}
              title={`${t(x.label)} (${x.key.toUpperCase()})`}
              aria-label={t(x.label)}
              className={`${toolBtn} ${CORE.includes(x.k) || (tool === x.k && !more) ? "max-sm:order-1 max-sm:min-w-0! max-sm:flex-1" : extra}`}
              onClick={() => {
                setTool(x.k);
                setMore(false);
                if (x.k !== "select") setSelected(null);
              }}
            >
              <Icon name={x.icon} />
            </button>
          ))}
          <span className="board-gap max-sm:hidden" aria-hidden="true" />
          {CHALK.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-pressed={shown === i}
              aria-label={t(COLOUR_NAMES[i])}
              title={t(COLOUR_NAMES[i])}
              onClick={() => chooseColour(i)}
              className={`board-chalk ${chalk} ${row2(palette)}`}
              style={{ background: c }}
            />
          ))}
          <label
            title={t("practice.board.c.custom")}
            data-on={typeof shown === "string" || undefined}
            className={`board-chalk ${chalk} has-[:focus-visible]:outline-2! has-[:focus-visible]:outline-offset-2! has-[:focus-visible]:outline-[var(--focus)]! ${row2(palette)}`}
            style={{ background: typeof shown === "string" ? shown : "conic-gradient(#ff5a5a, #ffd84d, #6fe06a, #58d8ff, #6a7dff, #ff6ad5, #ff5a5a)" }}
          >
            <input type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={typeof shown === "string" ? shown : "#ff6b6b"} aria-label={t("practice.board.c.custom")} onChange={(e) => chooseColour(e.target.value.toLowerCase())} />
          </label>
          <span className="board-gap max-sm:hidden" aria-hidden="true" />
          {([1, 2, 3] as const).map((s) => (
            <button key={s} type="button" aria-pressed={size === s} aria-label={t(SIZE_NAMES[s - 1])} title={t(SIZE_NAMES[s - 1])} onClick={() => setSize(s)} className={`${toolBtn} ${extra}`}>
              <span className="block rounded-full bg-current" style={{ width: 4 + s * 4, height: 4 + s * 4 }} />
            </button>
          ))}
        </div>
        <div className="relative flex flex-wrap items-center gap-1.5 max-sm:contents">
          <button
            type="button"
            className={`${toolBtn} order-1 min-w-0! flex-1 sm:hidden! ${more ? "bg-(--plane-3)!" : ""}`}
            aria-expanded={more}
            aria-label={t("practice.board.more")}
            onClick={() => {
              setMore(!more);
              setMenu(null);
            }}
          >
            <span className={`grid motion-safe:transition-transform ${more ? "rotate-45" : ""}`}><Icon name="plus" /></span>
          </button>
          <div className={`sm:relative ${more ? "max-sm:order-6" : "max-sm:hidden"}`} data-board-menu>
            <button type="button" className="btn btn-sm btn-outline" aria-expanded={menu === "goal"} aria-label={t("practice.board.pinGoal")} onClick={() => setMenu(menu === "goal" ? null : "goal")}>
              <Icon name="pushpin" /> {label(t("practice.board.pinGoal"))}
            </button>
            {menu === "goal" && (
              <div className={`${menuBox} w-72 gap-1`}>
                {unpinned.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface"
                    onClick={() => {
                      place({ k: "goal", w: 280, c: 1, text: "", goal: g.id });
                      setMenu(null);
                      setTool("select");
                    }}
                  >
                    {g.text}
                  </button>
                ))}
                {!unpinned.length && <p className="px-2 py-1 text-meta text-muted">{goals.some((g) => !g.done) ? t("practice.board.allPinned") : t("practice.board.noGoals")}</p>}
                <form
                  className="mt-1 flex gap-1 border-t border-line pt-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = newGoal.trim();
                    if (!text) return;
                    const goal = cleanGoal({ text, id: newId(), created: new Date().toISOString() });
                    if (!goal) return;
                    if (goals.length >= LIMITS.goals) return setMsg("practice.board.goalsFull");
                    // The new goal goes in the goal list and onto the board in one change.
                    if (place({ k: "goal", w: 280, c: 1, text: "", goal: goal.id }, undefined, [...goals, goal])) {
                      setNewGoal("");
                      setMenu(null);
                      setTool("select");
                    }
                  }}
                >
                  <input className="field min-w-0 flex-1 text-sm" value={newGoal} maxLength={LIMITS.text} placeholder={t("practice.board.newGoalPh")} aria-label={t("practice.board.newGoalPh")} onChange={(e) => setNewGoal(e.target.value)} />
                  <button type="submit" className="btn btn-sm btn-primary">{t("practice.board.add")}</button>
                </form>
              </div>
            )}
          </div>
          <div className={`sm:relative ${more ? "max-sm:order-6" : "max-sm:hidden"}`} data-board-menu>
            <button type="button" className="btn btn-sm btn-outline" aria-expanded={menu === "stage"} aria-label={t("practice.board.addStage")} onClick={() => setMenu(menu === "stage" ? null : "stage")}>
              <Icon name="stage" /> {label(t("practice.board.addStage"))}
            </button>
            {menu === "stage" && (
              <div className={`${menuBox} w-60 gap-0.5`}>
                {BOARD_STAGES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface"
                    onClick={() => {
                      place({ k: "stage", w: 560, c: 0, text: s.key });
                      setMenu(null);
                      setTool("select");
                    }}
                  >
                    {t(`practice.board.stage.${s.key}` as MessageKey)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={`sm:relative ${more ? "max-sm:order-6" : "max-sm:hidden"}`} data-board-menu>
            <button type="button" className="btn btn-sm btn-outline" aria-expanded={menu === "shape"} aria-label={t("practice.board.flow")} onClick={() => setMenu(menu === "shape" ? null : "shape")}>
              <Icon name="diamond" /> {label(t("practice.board.flow"))}
            </button>
            {menu === "shape" && (
              <div className={`${menuBox} w-64 gap-0.5`}>
                {SHAPES.map((s) => (
                  <button key={s} type="button" className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={() => addShape(s)}>
                    <span className="w-5 text-center text-base" aria-hidden="true"><Icon name={SHAPE_ICONS[s]} /></span>
                    {t(SHAPE_NAMES[s])}
                  </button>
                ))}
                <button type="button" className="mt-1 flex items-center gap-2 rounded border-t border-line px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={addMap}>
                  <span className="w-5 text-center text-base" aria-hidden="true"><Icon name="spark" /></span>
                  {t("practice.board.map")}
                </button>
                <p className="mt-1 border-t border-line px-2 pt-2 text-meta text-muted">{t("practice.board.flowHint")}</p>
              </div>
            )}
          </div>
          <div className={`sm:relative ${more ? "max-sm:order-6" : "max-sm:hidden"}`} data-board-menu>
            <button type="button" className="btn btn-sm btn-outline" aria-expanded={menu === "sticker"} aria-label={t("practice.board.stickers")} onClick={() => setMenu(menu === "sticker" ? null : "sticker")}>
              <Icon name="star" filled /> {label(t("practice.board.stickers"))}
            </button>
            {menu === "sticker" && (
              <div className={`${menuBox} max-h-[60vh] w-64 overflow-y-auto`}>
                <div className="mb-2 flex flex-wrap gap-1 border-b border-line pb-2" role="group" aria-label={t("practice.board.characters")}>
                  {STICKER_GAMES.map((g) => (
                    <button key={g} type="button" aria-pressed={iconGame === g} className="chip chip-sm" onClick={() => (setIconGame(g), setIconChar(null))}>
                      {GAMES[g].short}
                    </button>
                  ))}
                </div>
                {iconChar && (
                  <div className="mb-2 border-b border-line pb-2">
                    <div className="mb-1 flex items-center gap-1 text-meta">
                      <button type="button" className="rounded px-1.5 py-0.5 hover:bg-surface" aria-label={t("practice.board.characters")} title={t("practice.board.characters")} onClick={() => setIconChar(null)}>
                        <Icon name="arrowLeft" />
                      </button>
                      <span className="font-semibold">{CHARACTERS[iconGame].find((c) => c.key === iconChar)?.name}</span>
                      <span className="text-muted">{t("practice.board.costume")}</span>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {stickerCostumes(iconGame, iconChar).map((text, i) => (
                        <button
                          key={text}
                          type="button"
                          className="flex items-center justify-center rounded p-1 hover:bg-surface"
                          aria-label={`${CHARACTERS[iconGame].find((c) => c.key === iconChar)?.name ?? ""} ${i + 1}`}
                          onClick={() => {
                            place({ k: "sticker", w: 90, c: 0, text });
                            setMenu(null);
                            setIconChar(null);
                            setTool("select");
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={stickerIcon(text) ?? ""} alt="" width={28} height={28} style={{ width: 28, height: 28 }} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className={`mb-2 grid grid-cols-6 gap-1 border-b border-line pb-2 ${iconChar ? "hidden" : ""}`}>
                  {CHARACTERS[iconGame].flatMap((c) => {
                    const src = stickerIcon(`${iconGame}/${c.key}`);
                    if (!src) return [];
                    return [
                      <button
                        key={c.key}
                        type="button"
                        className="flex items-center justify-center rounded p-1 hover:bg-surface"
                        aria-label={c.name}
                        title={c.name}
                        onClick={() => {
                          if (stickerCostumes(iconGame, c.key).length > 1) return setIconChar(c.key);
                          place({ k: "sticker", w: 90, c: 0, text: `${iconGame}/${c.key}` });
                          setMenu(null);
                          setTool("select");
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" width={28} height={28} loading="lazy" style={{ width: 28, height: 28 }} />
                      </button>,
                    ];
                  })}
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {STICKERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="rounded p-1 text-2xl leading-none hover:bg-surface"
                      onClick={() => {
                        place({ k: "sticker", w: 90, c: 0, text: s });
                        setMenu(null);
                        setTool("select");
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <span className="board-gap max-sm:hidden" aria-hidden="true" />
          <button type="button" className={`${toolBtn} max-sm:order-1 max-sm:min-w-0! max-sm:flex-1`} onClick={undo} disabled={!hist.past.length} aria-label={t("practice.board.undo")} title={`${t("practice.board.undo")} (Ctrl+Z)`}><Icon name="undo" /></button>
          <button type="button" className={`${toolBtn} ${extra}`} onClick={redo} disabled={!hist.next.length} aria-label={t("practice.board.redo")} title={`${t("practice.board.redo")} (Ctrl+Y)`}><Icon name="redo" /></button>
          <span className={`flex items-center ${row2(!palette)}`}>
            <button type="button" className={toolBtn} onClick={() => step(-1)} aria-label={t("practice.board.zoomOut")} title={t("practice.board.zoomOut")}><Icon name="minus" /></button>
            <span className="w-11 text-center text-meta tabular-nums" aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" className={toolBtn} onClick={() => step(1)} aria-label={t("practice.board.zoomIn")} title={t("practice.board.zoomIn")}><Icon name="plus" /></button>
          </span>
          <button type="button" className={`${toolBtn} ${row2(!palette)}`} onClick={fit} aria-label={t("practice.board.fit")} title={t("practice.board.fit")}><Icon name="fit" /></button>
          <button
            type="button"
            className={`${toolBtn} board-key-wide`}
            aria-label={full ? t("practice.board.exitFull") : t("practice.board.full_screen")}
            title={full ? t("practice.board.exitFull") : t("practice.board.full_screen")}
            aria-pressed={full}
            onClick={() => (full ? document.exitFullscreen() : wrapRef.current?.requestFullscreen?.())?.catch?.(() => undefined)}
          >
            <Icon name="expand" />
          </button>
          <span className={`flex-1 ${row2(!palette)}`} />
          {!empty && (
            <div className={`sm:relative ${row2(!palette)}`} data-board-menu>
              <button type="button" className="btn btn-sm btn-outline" aria-expanded={menu === "share"} onClick={() => setMenu(menu === "share" ? null : "share")}>
                <Icon name="share" /> {t("practice.board.share")}
              </button>
              {menu === "share" && (
                <div className={`${menuBox} w-64 gap-0.5 sm:left-auto sm:right-0`}>
                  {canSend && <button type="button" className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={() => sharePicture("send")}><Icon name="share" /> {t("practice.board.share.send")}</button>}
                  <button type="button" className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={() => sharePicture("copy")}><Icon name="image" /> {t("practice.board.share.copyPic")}</button>
                  <button type="button" className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={() => sharePicture("save")}><Icon name="download" /> {t("practice.board.share.save")}</button>
                  <button type="button" className="rounded px-2 py-1.5 text-left text-sm hover:bg-surface" onClick={shareLink}><Icon name="link" /> {t("practice.board.share.link")}</button>
                  <p className="mt-1 border-t border-line px-2 pt-2 text-meta text-muted">{t("practice.board.share.linkHint")}</p>
                </div>
              )}
            </div>
          )}
          {!empty && (
            <button type="button" className={`${toolBtn} ${more ? "max-sm:order-6" : "max-sm:hidden!"}`} onClick={() => window.confirm(t("practice.board.clearHint")) && (commit({ items: [], strokes: [], links: [] }), setSelected(null))} title={`${t("practice.board.clear")}. ${t("practice.board.clearHint")}`} aria-label={t("practice.board.clear")}>
              <Icon name="trash" />
            </button>
          )}
          <button type="button" className="btn btn-sm btn-primary max-sm:hidden" onClick={onStart}><Icon name="triangleRight" /> {t("practice.board.start")}</button>
        </div>
        {/* On a phone it lies over the top of the board: in the page it pushed the board down under the finger that had just
            picked something up (round 1625). */}
        <div className={`min-h-5 flex-wrap items-center gap-2 text-meta max-sm:absolute max-sm:left-3 max-sm:top-full max-sm:z-10 max-sm:mt-5 max-sm:rounded-[3px] max-sm:bg-(--plane-3) max-sm:px-2 ${pick && !editing ? "flex" : "hidden sm:flex"} ${moving ? "max-sm:invisible" : ""}`}>
          <span className="text-muted max-sm:hidden">{pick ? t("practice.board.picked") : <TipLine text={t("practice.board.tip")} />}</span>
          {pick && EDITABLE.includes(pick.k) && (
            <button type="button" className="link max-sm:min-h-10 max-sm:px-2" onClick={() => startEdit(pick)}>{t("practice.board.edit")}</button>
          )}
          {pick?.k === "shape" && <button type="button" className="link max-sm:min-h-10 max-sm:px-2" onClick={() => nextStep(pick)}><Icon name="plus" /> {t("practice.board.next")}</button>}
          {pick && <button type="button" className="link text-danger max-sm:min-h-10 max-sm:px-2" onClick={() => (remove(pick.id), viewRef.current?.focus({ preventScroll: true }))}>{t("practice.board.remove")}</button>}
        </div>
        {/* Phones: where the rows break. */}
        <span className="order-2 basis-full sm:hidden" aria-hidden="true" />
        <span className="order-3 h-10 w-0 sm:hidden" aria-hidden="true" />
        {more && <span className="order-4 basis-full sm:hidden" aria-hidden="true" />}
        {more && <span className="order-6 basis-full sm:hidden" aria-hidden="true" />}
      </div>

      <div className="relative">
        {/* Said over the board, so it doesn't jump down and back (round 1625). */}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex flex-col items-start gap-2 max-sm:bottom-auto max-sm:top-16 [&>p]:rounded-[3px] [&>p]:bg-(--plane-2) [&>p]:px-3 [&>p]:py-2">
      {msg && <p className={`text-meta ${msg === "practice.board.map.hint" ? "text-brand" : "text-danger"}`} role={msg === "practice.board.map.hint" ? "status" : "alert"}>{t(msg, { n: BOARD.items })}</p>}
      {said && <p className="text-meta text-brand" role="status"><Icon name="check" /> {t(said)}</p>}
        </div>
        <div
          ref={viewRef}
          tabIndex={0}
          role="region"
          aria-label={t("practice.tab.board")}
          className={`board-frame overflow-auto ${full ? "h-[calc(100vh-10rem)]" : "h-[68vh] min-h-[360px]"}`}
          style={{ background: "#1f2b25" }}
        >
          <div style={{ width: BOARD.w * zoom, height: BOARD.h * zoom }} className="relative">
            <div
              ref={surfaceRef}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onClick={onPlace}
              className={`absolute left-0 top-0 origin-top-left select-none ${drawing ? (tool === "eraser" ? "cursor-cell" : "cursor-crosshair") : "cursor-grab"}`}
              style={{
                width: BOARD.w,
                height: BOARD.h,
                transform: `scale(${zoom})`,
                touchAction: drawing ? "none" : "pan-x pan-y",
                background:
                  "radial-gradient(ellipse at 20% 30%, rgba(255,255,255,0.05), transparent 45%), radial-gradient(ellipse at 75% 70%, rgba(255,255,255,0.04), transparent 50%), radial-gradient(ellipse at 60% 15%, rgba(255,255,255,0.03), transparent 40%), #22302a",
              }}
            >
              {/* Stages lie flat on the board, under the notes and pins. */}
              {[...board.items.filter((x) => x.k === "stage"), ...board.items.filter((x) => x.k !== "stage")].map((it) => {
                const m = moving?.id === it.id ? moving : null;
                return (
                  <BoardThing
                    key={it.id}
                    it={m ? { ...it, x: m.x, y: m.y, w: m.w } : it}
                    selected={selected === it.id}
                    editing={editing === it.id}
                    draftText={draftText}
                    setDraftText={setDraftText}
                    endEdit={endEdit}
                    goals={goals}
                    justPlaced={placed === it.id}
                    onLanded={() => setPlaced(null)}
                    onPick={(id) => {
                      if (!action.current) setSelected(id);
                    }}
                    onEdit={startEdit}
                    onNudge={nudge}
                    selectable={tool === "select"}
                    onDown={onItemDown}
                    onNext={nextStep}
                  />
                );
              })}
              <svg width={BOARD.w} height={BOARD.h} viewBox={`0 0 ${BOARD.w} ${BOARD.h}`} className="pointer-events-none absolute left-0 top-0" aria-hidden="true">
                <defs>
                  <filter id="chalk-edge" x="0" y="0" width="100%" height="100%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="3" />
                    <feDisplacementMap in="SourceGraphic" scale="2.5" />
                  </filter>
                </defs>
                <g filter="url(#chalk-edge)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {[...board.strokes, ...linkLines].map((s) => (
                    <path key={s.id} d={strokePath(s)} stroke={ink(s.c)} strokeWidth={WIDTHS[s.w] * (s.k === "hi" ? 3 : 1)} opacity={erasing.has(s.id) ? 0.15 : s.k === "hi" ? 0.35 : 0.92} />
                  ))}
                </g>
                {draft && <path d={strokePath(draft)} stroke={ink(draft.c)} strokeWidth={WIDTHS[draft.w] * (draft.k === "hi" ? 3 : 1)} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={draft.k === "hi" ? 0.35 : 0.92} />}
                {linkDraft &&
                  (() => {
                    const from = board.items.find((x) => x.id === linkDraft.from);
                    if (!from) return null;
                    const r = rectOf(from);
                    return <path d={strokePath({ id: "draft", k: "arrow", c: colour, w: 1, p: [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2), Math.round(linkDraft.x), Math.round(linkDraft.y)] })} stroke={ink(colour)} strokeWidth={4} strokeDasharray="10 10" fill="none" strokeLinecap="round" opacity={0.8} />;
                  })()}
              </svg>
            </div>
          </div>
        </div>
        {empty && !draft && (
          <p className="pointer-events-none absolute inset-x-6 top-1/3 text-center text-lg font-semibold text-white/80">{t("practice.board.empty")}</p>
        )}
      </div>
      <button type="button" className="btn btn-md btn-primary self-center sm:hidden" onClick={onStart}>{t("practice.board.start")}</button>
      <p className="hidden text-meta text-muted sm:block">{t("practice.board.keys")}</p>
    </section>
  );
}

const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readShared = () => (window.location.hash.startsWith("#b=") ? window.location.hash.slice(3) : "");

/** The tip under the tools, with the move tool's own icon where the words have a hand. */
function TipLine({ text }: { text: string }) {
  const [before, after] = text.split("✋");
  return after === undefined ? <>{text}</> : <>{before}<Icon name="cursor" />{after}</>;
}

/** A board someone shared by link (/practice#b=…): look at it, then put it on your own board (or don't). */
function SharedBoard({ replaces, words, onUse }: { replaces: boolean; words: { stage: (key: string) => string; goal: string }; onUse: (b: Board) => void }) {
  const t = useT();
  const code = useSyncExternalStore(subscribeHash, readShared, () => "");
  const [got, setGot] = useState<{ code: string; board: Board | null; picture: string } | null>(null);
  const wordsNow = useRef(words);
  useEffect(() => {
    wordsNow.current = words;
  });
  useEffect(() => {
    if (!code) return;
    let live = true;
    decodeBoard(code).then(async (board) => {
      const icons = board ? await stickerPictures(board) : undefined;
      if (!live) return;
      let picture = "";
      try {
        if (board) picture = boardPicture(board, [], wordsNow.current, icons).toDataURL("image/png");
      } catch {
        /* no preview */
      }
      setGot({ code, board, picture });
    });
    return () => {
      live = false;
    };
  }, [code]);
  if (!code || got?.code !== code) return null;
  const close = () => {
    history.replaceState(null, "", "/practice");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  return (
    <section aria-labelledby="shared-board" className="card flex flex-col gap-2 card-cut p-4">
      <h2 id="shared-board" className="font-bold">{t("practice.board.shared.title")}</h2>
      {!got.board ? (
        <p className="text-meta text-danger">{t("practice.share.broken")}</p>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn in this browser, not a file */}
          {got.picture && <img src={got.picture} alt={t("practice.board.shared.alt")} className="max-h-72 w-full card object-contain" style={{ background: "#22302a" }} />}
          {replaces && <p className="text-meta text-muted">{t("practice.board.shared.replaces")}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {got.board && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              onUse(got.board!);
              close();
            }}
          >
            {t("practice.board.shared.use")}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-outline" onClick={close}>{t("practice.share.no")}</button>
      </div>
    </section>
  );
}

/** What a pinned thing is called to a screen reader. */
function thingName(it: BoardItem, goals: { id: string; text: string }[], t: ReturnType<typeof useT>): string {
  if (it.k === "goal") return `${t("practice.board.goal")}: ${goals.find((g) => g.id === it.goal)?.text ?? ""}`;
  if (it.k === "stage") return t(`practice.board.stage.${it.text}` as MessageKey);
  if (it.k === "sticker") {
    const [game, key] = it.text.split("/");
    return (key && CHARACTERS[game as GameKey]?.find((c) => c.key === key)?.name) || it.text;
  }
  const kind = t(it.k === "note" ? "practice.board.tool.note" : it.k === "text" ? "practice.board.tool.text" : SHAPE_NAMES[it.s ?? "rect"]);
  return it.text ? `${kind}: ${it.text}` : kind;
}

/** One thing pinned to the board: a note, chalk writing, a goal, a stage, a flowchart shape or a sticker. */
function BoardThing({
  it,
  selected,
  editing,
  draftText,
  setDraftText,
  endEdit,
  goals,
  selectable,
  justPlaced,
  onLanded,
  onPick,
  onEdit,
  onNudge,
  onDown,
  onNext,
}: {
  it: BoardItem;
  selected: boolean;
  editing: boolean;
  draftText: string;
  setDraftText: (s: string) => void;
  endEdit: () => void;
  goals: { id: string; text: string; cue: string; link: string; done: boolean }[];
  selectable: boolean;
  justPlaced: boolean;
  onLanded: () => void;
  onPick: (id: string) => void;
  onEdit: (it: BoardItem) => void;
  onNudge: (id: string, dx: number, dy: number) => void;
  onDown: (e: React.PointerEvent, it: BoardItem, kind: "move" | "size") => void;
  onNext: (it: BoardItem) => void;
}) {
  const t = useT();
  const ring = `${selected ? "outline outline-[3px] outline-offset-4 outline-[#ffd84d]" : ""} ${justPlaced ? "hit-pop" : ""}`;
  // Without a mouse (round 1625): Tab reaches each pinned thing and picks it, the arrows move it (Shift: further),
  // Enter changes its words, Delete removes it.
  const hold = {
    role: "group",
    "aria-label": thingName(it, goals, t),
    tabIndex: selectable && !editing ? 0 : undefined,
    onAnimationEnd: onLanded,
    onFocus: (e: React.FocusEvent) => {
      if (e.target === e.currentTarget && selectable) onPick(it.id);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      const by = e.shiftKey ? 60 : 12;
      const ways: Record<string, [number, number] | undefined> = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] };
      const way = ways[e.key];
      if (way) {
        e.preventDefault();
        onNudge(it.id, way[0], way[1]);
        const el = e.currentTarget;
        requestAnimationFrame(() => el.scrollIntoView({ block: "nearest", inline: "nearest" }));
      } else if (e.key === "Enter" && EDITABLE.includes(it.k)) {
        e.preventDefault();
        onEdit(it);
      }
    },
  };
  const handle = selected && !editing && (
    <span
      onPointerDown={(e) => onDown(e, it, "size")}
      className="absolute -bottom-3 -right-3 h-6 w-6 cursor-ew-resize rounded-full border-2 border-[#22302a] bg-[#ffd84d]"
      aria-hidden="true"
    />
  );
  const box = `absolute ${selectable ? (editing ? "" : "cursor-move touch-none") : "pointer-events-none"}`;
  const pos = { left: it.x, top: it.y, width: it.w };
  const textarea = (className: string, style: React.CSSProperties) => (
    <textarea
      autoFocus
      value={draftText}
      maxLength={BOARD.text}
      rows={Math.max(2, draftText.split("\n").length)}
      placeholder={t("practice.board.notePh")}
      aria-label={t("practice.board.notePh")}
      onChange={(e) => setDraftText(e.target.value)}
      onBlur={endEdit}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
          const el = e.target as HTMLTextAreaElement;
          const thing = el.closest<HTMLElement>("[data-bid]");
          el.blur();
          requestAnimationFrame(() => thing?.focus({ preventScroll: true })); // back on the note, not the top of the page
        }
      }}
      className={`w-full resize-none border-0 bg-transparent outline-none ${className}`}
      style={style}
    />
  );

  if (it.k === "shape") {
    const h = shapeHeight(it);
    const c = ink(it.c);
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} flex items-center justify-center rounded`} style={{ ...pos, height: h, color: c }} onPointerDown={(e) => onDown(e, it, "move")}>
        <svg className="absolute left-0 top-0" width={it.w} height={h} fill={c} fillOpacity={0.14} stroke={c} strokeWidth={4} strokeLinejoin="round" aria-hidden="true">
          {it.s === "oval" ? (
            <ellipse cx={it.w / 2} cy={h / 2} rx={it.w / 2 - 3} ry={h / 2 - 3} />
          ) : it.s === "diamond" ? (
            <polygon points={`${it.w / 2},3 ${it.w - 3},${h / 2} ${it.w / 2},${h - 3} 3,${h / 2}`} />
          ) : (
            <rect x={3} y={3} width={it.w - 6} height={h - 6} rx={it.s === "round" ? (h - 6) / 2 : 6} />
          )}
        </svg>
        <div className="relative text-center" style={{ width: it.s === "diamond" ? "55%" : "84%" }}>
          {editing ? (
            textarea("text-center text-[24px] font-semibold leading-tight placeholder:text-white/70", { color: c })
          ) : (
            <p className="whitespace-pre-wrap break-words text-[24px] font-semibold leading-tight">{it.text}</p>
          )}
        </div>
        {handle}
        {selected && !editing && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onNext(it)}
            title={t("practice.board.next")}
            aria-label={t("practice.board.next")}
            className="absolute -bottom-12 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border-2 border-[#22302a] bg-[#ffd84d] text-2xl font-bold leading-none text-[#22302a]"
          >
            +
          </button>
        )}
      </div>
    );
  }
  const icon = it.k === "sticker" ? stickerIcon(it.text) : null;
  if (icon) {
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded`} style={{ ...pos, height: it.w }} onPointerDown={(e) => onDown(e, it, "move")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" draggable={false} className="pointer-events-none block select-none" style={{ width: it.w, height: it.w, imageRendering: pixelArtIcon(icon, it.w) ? "pixelated" : undefined }} />
        {handle}
      </div>
    );
  }
  if (it.k === "sticker") {
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded text-center`} style={{ ...pos, height: Math.round(it.w * 1.1), fontSize: Math.round(it.w * 0.8), lineHeight: 1.3 }} onPointerDown={(e) => onDown(e, it, "move")}>
        <span aria-hidden="true">{it.text}</span>
        {handle}
      </div>
    );
  }
  if (it.k === "note") {
    const bg = paper(it.c);
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded-sm p-4 pt-6 shadow-[4px_6px_12px_rgba(0,0,0,0.45)]`} style={{ ...pos, background: bg, color: inkOn(bg), transform: `rotate(${tilt(it.id)}deg)` }} onPointerDown={(e) => onDown(e, it, "move")}>
        <span className="absolute left-1/2 top-1.5 h-4 w-4 -translate-x-1/2 rounded-full bg-[#d6453d] shadow" aria-hidden="true" />
        {editing ? textarea("text-[26px] leading-snug placeholder:text-current placeholder:opacity-70", { color: inkOn(bg) }) : <p className="whitespace-pre-wrap break-words text-[26px] leading-snug">{it.text}</p>}
        {handle}
      </div>
    );
  }
  if (it.k === "text") {
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded`} style={{ ...pos, color: ink(it.c) }} onPointerDown={(e) => onDown(e, it, "move")}>
        {editing ? (
          textarea("text-[34px] font-semibold leading-tight placeholder:text-white/70", { color: ink(it.c) })
        ) : (
          <p className="whitespace-pre-wrap break-words text-[34px] font-semibold leading-tight" style={{ textShadow: "0 0 1px rgba(255,255,255,0.4)" }}>{it.text}</p>
        )}
        {handle}
      </div>
    );
  }
  if (it.k === "goal") {
    const g = goals.find((x) => x.id === it.goal);
    if (!g) return null;
    return (
      <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded-md border-2 p-4 shadow-[4px_6px_12px_rgba(0,0,0,0.45)]`} style={{ ...pos, background: "#fdfaf0", borderColor: ink(it.c), color: "#2a2620" }} onPointerDown={(e) => onDown(e, it, "move")}>
        <span className="absolute left-1/2 top-1.5 h-4 w-4 -translate-x-1/2 rounded-full bg-[#d6453d] shadow" aria-hidden="true" />
        <p className="text-[15px] font-bold uppercase tracking-wide" style={{ color: "#8a6d1f" }}><Icon name="target" /> {t("practice.board.goal")}</p>
        <p className={`mt-1 text-[22px] font-bold leading-snug ${g.done ? "line-through opacity-60" : ""}`}>{g.text}</p>
        {g.cue && <p className="mt-1 text-[18px] leading-snug"><Icon name="chevronRight" /> {g.cue}</p>}
        <div className="mt-2 flex items-center gap-4 text-[16px]" onPointerDown={(e) => e.stopPropagation()}>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" className="h-5 w-5" checked={g.done} onChange={(e) => {
              const done = e.target.checked; // read now: the change can be made again later, when a save clashes
              updateDoc((d) => ({ ...d, goals: d.goals.map((x) => (x.id === g.id ? { ...x, done } : x)) }));
            }} />
            {t("practice.board.goalDone")}
          </label>
          {g.link && <PracticeLink href={g.link} className="underline">{t("practice.board.open")}</PracticeLink>}
        </div>
        {handle}
      </div>
    );
  }
  const pic = stagePicture(it.text, it.w);
  if (!pic) return null;
  const c = ink(it.c);
  return (
    <div data-bid={it.id} {...hold} className={`${box} ${ring} rounded`} style={{ ...pos, height: pic.h + 30 }} onPointerDown={(e) => onDown(e, it, "move")}>
      <p className="text-[16px] font-semibold opacity-70" style={{ color: c }}>{t(`practice.board.stage.${it.text}` as MessageKey)}</p>
      <svg width={it.w} height={pic.h} viewBox={`0 0 ${it.w} ${pic.h}`} aria-hidden="true">
        <path d={pic.body} fill={c} fillOpacity={0.12} stroke={c} strokeWidth={3} strokeLinejoin="round" />
        {pic.platforms.map((d, i) => (
          <path key={i} d={d} stroke={c} strokeWidth={5} strokeLinecap="round" fill="none" />
        ))}
        {pic.ledges.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={5} fill="#ffd84d" />
        ))}
      </svg>
      {handle}
    </div>
  );
}
