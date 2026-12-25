"use client";
// The Tree tab (lib/practiceTree.ts): the player's own outline. Characters at the top, areas under them, their own
// notes under those. Click a character to open its tree; open any branch as the page; search across all of it.
import UiIcon from "@/components/ui/Icon";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { CHARACTERS } from "@/lib/characters";
import { GAME_KEYS, GAMES, type GameKey } from "@/lib/games";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";
import { LIMITS } from "@/lib/practice";
import { CHALK, stickerCostumes, stickerIcon } from "@/lib/practiceBoard";
import { updateDoc, usePractice } from "@/lib/practiceStore";
import { addBranch, addCharacter, addNode, AREAS, BOARD_BRANCHES, branchOnBoard, placeNode, branchToShare, childrenOf, decodeBranch, encodeBranch, findIn, indent, markCounts, MORE_AREAS, moveNode, outdent, patchNode, pathTo, removeNode, TREE, treeRoom, under, type Mark, type SharedBranch, type Tree, type TreeNode } from "@/lib/practiceTree";
import { FLOW_BOARD, flowOnBoard, hasFlow } from "@/lib/practiceTreeFlow";
import { nowBranches, routineFromBranch } from "@/lib/practiceTreeLinks";
import { addGoal } from "./GoalsTab";
import TreeFlow from "./TreeFlow";

const MARK_COLOR = ["transparent", CHALK[1], CHALK[3], CHALK[4]] as const;
const MARK_NAME: MessageKey[] = ["practice.tree.mark.0", "practice.tree.mark.1", "practice.tree.mark.2", "practice.tree.mark.3"];
const OPEN_KEY = "smashy.practice.tree.open";
const VIEW_KEY = "smashy.practice.tree.view";
const readView = (): "list" | "flow" => {
  try {
    return localStorage.getItem(VIEW_KEY) === "flow" ? "flow" : "list";
  } catch {
    return "list";
  }
};

const setTree = (change: (t: Tree) => Tree) => updateDoc((d) => ({ ...d, tree: change(d.tree) }));

function Icon({ icon, size = 22 }: { icon: string; size?: number }) {
  const src = icon ? stickerIcon(icon) : null;
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} loading="lazy" className="shrink-0" style={{ width: size, height: size }} />;
}
function Dot({ mark, label }: { mark: Mark; label: string }) {
  if (!mark) return null;
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/30" style={{ background: MARK_COLOR[mark] }} role="img" aria-label={label} title={label} />;
}

/** A branch to show when the Tree tab next opens (set by "Now in your tree" on Today). */
const goTo = { id: "" };

/** Today's card: the branches the player marked Now, one click from where they live in the tree. */
export function NowInTree({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const p = usePractice();
  const now = nowBranches(p.doc.tree);
  if (!now.length) return null;
  return (
    <section aria-labelledby="nowtree" className="card flex flex-col gap-2 p-4">
      <h2 id="nowtree" className="font-bold">{t("practice.tree.nowTitle")}</h2>
      <ul className="flex flex-col divide-y divide-line">
        {now.map((path) => {
          const n = path[path.length - 1];
          const run = n.routine ? p.doc.routines.find((r) => r.id === n.routine) : undefined;
          return (
            <li key={n.id} className="flex items-center gap-2 py-1.5">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-brand"
                onClick={() => {
                  goTo.id = n.id;
                  onOpen();
                }}
              >
                <Icon icon={path[0].icon} size={20} />
                <Dot mark={1} label={t(MARK_NAME[1])} />
                <span className="min-w-0 break-words text-sm">
                  {path.slice(0, -1).map((x) => <Fragment key={x.id}>{x.title} <UiIcon name="chevronRight" /> </Fragment>)}
                  <span className="font-semibold">{n.title}</span>
                </span>
              </button>
              {run && <Link href={`/practice/session?start=${run.id}`} className="btn btn-sm btn-outline shrink-0" aria-label={t("practice.tree.routineStart", { name: run.name })} title={t("practice.tree.routineStart", { name: run.name })}><UiIcon name="triangleRight" /></Link>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Pick a game, then a character. */
function CharacterPicker({ onPick, onClose }: { onPick: (game: GameKey, key: string) => void; onClose: () => void }) {
  const t = useT();
  const [game, setGame] = useState<GameKey>("melee");
  return (
    <div className="flex flex-col gap-2 card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t("practice.tree.pick")}</p>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>{t("practice.tree.done")}</button>
      </div>
      <div className="flex flex-wrap gap-1">
        {GAME_KEYS.map((g) => (
          <button key={g} type="button" aria-pressed={game === g} className="chip chip-sm" onClick={() => setGame(g)}>
            {GAMES[g].short}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {CHARACTERS[game].map((c) => {
          const icon = `${game}/${c.key}`;
          return (
            <button key={c.key} type="button" className="flex items-center gap-1 rounded border border-transparent p-1 text-meta hover:border-line hover:bg-surface" aria-label={c.name} title={c.name} onClick={() => onPick(game, c.key)}>
              {stickerIcon(icon) ? <Icon icon={icon} size={28} /> : c.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Type a branch, Enter, type the next. */
function AddForm({ placeholder, ideas, onAdd, onClose, onCharacter }: { placeholder: string; ideas: string[]; onAdd: (title: string) => boolean; onClose: () => void; onCharacter?: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && onAdd(text)) setText("");
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        <input
          className="field min-w-0 flex-1 py-1"
          value={text}
          maxLength={TREE.title}
          placeholder={placeholder}
          aria-label={placeholder}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
        />
        <button type="submit" className="btn btn-sm btn-primary">{t("practice.tree.add")}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>{t("practice.tree.done")}</button>
      </div>
      {(ideas.length > 0 || onCharacter) && (
        <div className="flex flex-wrap items-center gap-1">
          {ideas.map((idea) => (
            <button key={idea} type="button" className="chip chip-sm" onClick={() => onAdd(idea)}>
              + {idea}
            </button>
          ))}
          {onCharacter && (
            <button type="button" className="chip chip-sm" onClick={onCharacter}>
              + {t("practice.tree.charHere")}
            </button>
          )}
        </div>
      )}
    </form>
  );
}

/** A branch's name, notes, mark and what can be done with it. */
function NodePanel({ node, tree, onOpen, onAdd, onGone, isPage }: { node: TreeNode; tree: Tree; onOpen: () => void; onAdd: () => void; onGone: () => void; isPage: boolean }) {
  const t = useT();
  const p = usePractice();
  const [title, setTitle] = useState(node.title);
  const [note, setNote] = useState(node.note);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [goalFull, setGoalFull] = useState(false);
  const [onBoard, setOnBoard] = useState<"" | "done" | "full">("");
  const [made, setMade] = useState<"" | "done" | "full">("");
  const [iconGame, iconKey] = node.icon.split("/");
  const costumes = node.icon ? stickerCostumes(iconGame as GameKey, iconKey) : [];
  const routine = p.doc.routines.find((r) => r.id === node.routine);
  const sibs = childrenOf(tree, node.parent);
  const i = sibs.findIndex((n) => n.id === node.id);
  const path = pathTo(tree, node.id);
  const below = under(tree, node.id).size;
  const boardMost = hasFlow(tree, node.id) ? FLOW_BOARD : BOARD_BRANCHES;
  const goalText = (path.length > 1 ? `${path[0].title}: ${node.title}` : node.title).slice(0, LIMITS.text);
  const hasGoal = p.doc.goals.some((g) => g.text === goalText);
  // Notes typed and then left by closing the panel (not by clicking away) are kept too.
  const latest = useRef({ note, saved: node.note });
  useEffect(() => {
    latest.current = { note, saved: node.note };
  });
  useEffect(
    () => () => {
      const { note: typed, saved } = latest.current;
      if (typed.trim() !== saved) setTree((x) => patchNode(x, node.id, { note: typed }));
    },
    [node.id],
  );
  const saveTitle = () => (title.trim() && title.trim() !== node.title ? setTree((x) => patchNode(x, node.id, { title })) : setTitle(node.title));
  const drop = () => {
    setTree((x) => removeNode(x, node.id));
    onGone();
  };
  const small = "btn btn-sm btn-ghost px-2";
  return (
    <div className="flex flex-col gap-2 card p-3">
      <label className="flex flex-col gap-1 text-meta font-semibold">
        {t("practice.tree.name")}
        <input className="field py-1 text-sm font-normal" value={title} maxLength={TREE.title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
      </label>
      <label className="flex flex-col gap-1 text-meta font-semibold">
        {t("practice.tree.note")}
        <textarea className="field min-h-20 text-sm font-normal" value={note} maxLength={TREE.note} placeholder={t("practice.tree.notePh")} onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== node.note && setTree((x) => patchNode(x, node.id, { note }))} />
      </label>
      {costumes.length > 1 && (
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("practice.board.costume")}>
          <span className="text-meta font-semibold">{t("practice.board.costume")}</span>
          {costumes.map((icon, n) => (
            <button key={icon} type="button" aria-pressed={node.icon === icon} aria-label={`${node.title} ${n + 1}`} className={`rounded border p-0.5 ${node.icon === icon ? "border-brand bg-brand/15" : "border-transparent hover:border-line"}`} onClick={() => setTree((x) => patchNode(x, node.id, { icon }))}>
              <Icon icon={icon} size={24} />
            </button>
          ))}
        </div>
      )}
      {p.doc.routines.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-meta font-semibold">
            {t("practice.tree.routine")}
            <select className="field min-w-0 py-1 text-sm font-normal" value={routine ? routine.id : ""} onChange={(e) => {
              const id = e.target.value;
              setTree((x) => patchNode(x, node.id, { routine: id }));
            }}>
              <option value="">{t("practice.tree.routineNone")}</option>
              {p.doc.routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          {routine && <Link href={`/practice/session?start=${routine.id}`} className="btn btn-sm btn-primary"><UiIcon name="triangleRight" /> {t("practice.tree.routineStart", { name: routine.name })}</Link>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("practice.tree.mark")}>
        <span className="text-meta font-semibold">{t("practice.tree.mark")}</span>
        {([0, 1, 2, 3] as Mark[]).map((m) => (
          <button key={m} type="button" aria-pressed={node.mark === m} className="chip chip-sm" onClick={() => setTree((x) => patchNode(x, node.id, { mark: m }))}>
            {m > 0 && <span className="inline-block h-2.5 w-2.5 rounded-full border border-black/30" style={{ background: MARK_COLOR[m] }} aria-hidden="true" />}
            {t(MARK_NAME[m])}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="btn btn-sm btn-outline" disabled={path.length >= TREE.depth} title={path.length >= TREE.depth ? t("practice.tree.deep") : undefined} onClick={onAdd}>
          + {t("practice.tree.addUnder")}
        </button>
        {!isPage && <button type="button" className="btn btn-sm btn-outline" onClick={onOpen}><UiIcon name="expand" /> {t("practice.tree.open")}</button>}
        <button type="button" className={small} disabled={i <= 0} aria-label={t("practice.tree.up")} title={t("practice.tree.up")} onClick={() => setTree((x) => moveNode(x, node.id, -1))}><UiIcon name="arrowUp" /></button>
        <button type="button" className={small} disabled={i < 0 || i >= sibs.length - 1} aria-label={t("practice.tree.down")} title={t("practice.tree.down")} onClick={() => setTree((x) => moveNode(x, node.id, 1))}><UiIcon name="arrowDown" /></button>
        {!isPage && (
          <>
            <button type="button" className={small} disabled={!node.parent} aria-label={t("practice.tree.out")} title={t("practice.tree.out")} onClick={() => setTree((x) => outdent(x, node.id))}><UiIcon name="outdent" /></button>
            <button type="button" className={small} disabled={i <= 0 || indent(tree, node.id) === tree} aria-label={t("practice.tree.in")} title={t("practice.tree.in")} onClick={() => setTree((x) => indent(x, node.id))}><UiIcon name="indent" /></button>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className="btn btn-sm btn-ghost" disabled={hasGoal} onClick={() => setGoalFull(!addGoal({ text: goalText, cue: "" }))}>
          {hasGoal ? <><UiIcon name="check" /> {t("practice.tree.goalDone")}</> : <><UiIcon name="target" /> {t("practice.tree.goal")}</>}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={async () => {
            const b = branchToShare(tree, node.id);
            const code = b && (await encodeBranch(b));
            if (!code) return;
            const url = `${window.location.origin}/practice#t=${code}`;
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              window.prompt(t("practice.share.copyHere"), url);
            }
          }}
        >
          {copied ? <><UiIcon name="check" /> {t("practice.share.copied")}</> : <><UiIcon name="share" /> {t("practice.tree.share")}</>}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          disabled={onBoard === "done"}
          onClick={() => {
            let ok = false;
            updateDoc((d) => {
              // A branch whose branches hold answers is drawn as a branching picture; any other as the map colored by marks.
              const next = hasFlow(d.tree, node.id) ? flowOnBoard(d.board, d.tree, node.id) : branchOnBoard(d.board, d.tree, node.id, [t("practice.board.map.now"), t("practice.board.map.later"), t("practice.board.map.ok")]);
              ok = next !== null;
              return next ? { ...d, board: next } : d;
            });
            setOnBoard(ok ? "done" : "full");
          }}
        >
          <UiIcon name="grid" /> {t("practice.tree.board")}
        </button>
        {!routine && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              let ok = false;
              updateDoc((d) => {
                const next = routineFromBranch(d, node.id);
                ok = next !== null;
                return next?.doc ?? d;
              });
              setMade(ok ? "done" : "full");
            }}
          >
            <UiIcon name="clock" /> {t("practice.tree.makeRoutine")}
          </button>
        )}
        {sure ? (
          <>
            <span className="text-meta text-danger">{t("practice.tree.deleteSure", { n: below })}</span>
            <button type="button" className="btn btn-sm btn-outline" onClick={drop}>{t("practice.tree.deleteYes")}</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSure(false)}>{t("practice.tree.keep")}</button>
          </>
        ) : (
          <button type="button" className="btn btn-sm btn-ghost text-danger" onClick={() => (below ? setSure(true) : drop())}>
            {t("practice.tree.delete")}
          </button>
        )}
      </div>
      {goalFull && <p className="text-meta text-danger" role="alert">{t("practice.goals.full", { n: LIMITS.goals })}</p>}
      {made === "done" && <p className="text-meta" role="status"><UiIcon name="check" /> {t("practice.tree.routineMade")}</p>}
      {made === "full" && <p className="text-meta text-danger" role="alert">{t("practice.routines.full", { n: LIMITS.routines })}</p>}
      {onBoard === "full" && <p className="text-meta text-danger" role="alert">{t("practice.board.map.full")}</p>}
      {onBoard === "done" && (
        <p className="text-meta" role="status">
          <UiIcon name="check" /> {t("practice.tree.boardDone")}{" "}
          {childrenOf(tree, node.id).length > boardMost && `${t("practice.tree.boardSome", { n: boardMost })} `}
          <button
            type="button"
            className="link"
            onClick={() => {
              history.replaceState(null, "", "/practice");
              window.dispatchEvent(new HashChangeEvent("hashchange"));
            }}
          >
            {t("practice.tree.boardOpen")}
          </button>
        </p>
      )}
    </div>
  );
}

const subscribeHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
const readShared = () => (window.location.hash.startsWith("#t=") ? window.location.hash.slice(3) : "");

/** A branch someone shared by link: look at it, then add a copy (or don't). */
function SharedBranchCard({ onAdded }: { onAdded: (id: string) => void }) {
  const t = useT();
  const p = usePractice();
  const code = useSyncExternalStore(subscribeHash, readShared, () => "");
  const [got, setGot] = useState<{ code: string; branch: SharedBranch | null } | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!code) return;
    let live = true;
    void decodeBranch(code).then((branch) => live && setGot({ code, branch }));
    return () => {
      live = false;
    };
  }, [code]);
  if (!code || got?.code !== code) return null;
  const b = got.branch;
  const close = () => {
    history.replaceState(null, "", "/practice#tree");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };
  const depth = (i: number): number => (b && i > 0 && b[i].parent >= 0 ? 1 + depth(b[i].parent) : 0);
  return (
    <section aria-labelledby="sharedbranch" className="card flex flex-col gap-2 card-cut p-4">
      <h2 id="sharedbranch" className="font-bold">{t("practice.tree.shared.title")}</h2>
      {!b ? (
        <p className="text-sm text-danger">{t("practice.share.broken")}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-0.5 text-sm">
            {b.map((n, i) => (
              <li key={i} className="flex items-start gap-1.5" style={{ paddingLeft: depth(i) * 16 }}>
                <Icon icon={n.icon} size={18} />
                <span className="min-w-0 break-words">
                  <span className={i ? "" : "font-semibold"}>{n.title}</span>
                  {n.note && <span className="block whitespace-pre-wrap text-meta text-muted">{n.note}</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-meta text-muted">{t("practice.tree.shared.note")}</p>
          {full && <p className="text-meta text-danger" role="alert">{t("practice.tree.full")}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {b && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!p.ready}
            onClick={() => {
              let id = "";
              setTree((x) => {
                const made = addBranch(x, b);
                id = made?.id ?? "";
                return made?.tree ?? x;
              });
              if (!id) return setFull(true);
              close();
              onAdded(id);
            }}
          >
            + {t("practice.tree.shared.add")}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={close}>{t("practice.share.no")}</button>
      </div>
    </section>
  );
}

const readOpen = (): Set<string> => {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, TREE.nodes) : []);
  } catch {
    return new Set();
  }
};

export default function TreeTab() {
  const t = useT();
  const p = usePractice();
  const tree = p.doc.tree;
  // Arriving from "Now in your tree": that branch's character is the page, the way down to it is open, it is picked.
  const [atId, setAt] = useState(() => pathTo(tree, goTo.id)[0]?.id ?? "");
  const [open, setOpenSet] = useState<Set<string>>(() => {
    const was = readOpen();
    pathTo(tree, goTo.id).slice(1, -1).forEach((n) => was.add(n.id));
    return was;
  });
  const [sel, setSel] = useState<string | null>(() => (pathTo(tree, goTo.id).length > 1 ? goTo.id : null));
  useEffect(() => {
    goTo.id = "";
  }, []);
  /** Where the add form is: a branch's id, "" for the top, null for nowhere. */
  const [adding, setAdding] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  /** The open branch as an outline to edit, or as a flow to read (lib/practiceTreeFlow.ts). */
  const [view, setViewState] = useState<"list" | "flow">(readView);
  const setView = (v: "list" | "flow") => {
    setViewState(v);
    setSel(null);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };
  const [msg, setMsg] = useState<MessageKey | null>(null);
  /** The branch being dragged by its handle, and where it would land: before, inside or after the branch it's over. */
  const [drag, setDrag] = useState<{ id: string; over: string; zone: "before" | "inside" | "after" } | null>(null);

  const at = tree.find((n) => n.id === atId) ?? null;
  const setOpen = (change: (s: Set<string>) => void) => {
    const next = new Set(open);
    change(next);
    setOpenSet(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    } catch {}
  };
  const go = (id: string) => {
    setAt(id);
    setSel(null);
    setAdding(null);
    setPicking(null);
    setQuery("");
    setMsg(null);
  };
  /** Shows a branch where it lives: its top branch as the page, everything above it open, itself picked. */
  const reveal = (id: string) => {
    const path = pathTo(tree, id);
    go(path[0]?.id ?? "");
    setOpen((s) => path.slice(1, -1).forEach((n) => s.add(n.id)));
    setSel(path.length > 1 ? id : null);
  };
  const add = (parent: string, title: string): boolean => {
    let id = "";
    setTree((x) => {
      const made = addNode(x, parent, { title });
      id = made?.id ?? "";
      return made?.tree ?? x;
    });
    setMsg(id ? null : "practice.tree.full");
    if (id && parent) setOpen((s) => s.add(parent));
    return id !== "";
  };
  const addWho = (parent: string, game: GameKey, key: string) => {
    let id = "";
    // A character at the top gets the starting areas; one under a branch (a matchup) starts bare.
    setTree((x) => {
      const made = addCharacter(x, parent, game, key, parent ? [] : AREAS.map((a) => t(a)));
      id = made?.id ?? "";
      return made?.tree ?? x;
    });
    setPicking(null);
    if (!id) return setMsg("practice.tree.full");
    setMsg(null);
    if (parent) setOpen((s) => s.add(parent));
    else go(id);
  };
  const startDrag = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDrag({ id, over: "", zone: "inside" });
    setSel(null);
    setAdding(null);
    setPicking(null);
  };
  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return;
    // Near the top or bottom of the screen, the page follows.
    if (e.clientY < 70) window.scrollBy(0, -14);
    else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-tid]");
    const over = el?.dataset.tid ?? "";
    let next: typeof drag = { id: drag.id, over: "", zone: "inside" };
    if (el && over && over !== drag.id && !under(tree, drag.id).has(over)) {
      const r = el.getBoundingClientRect();
      const y = (e.clientY - r.top) / Math.max(1, r.height);
      // A character's chip at the top only takes a branch in; a row takes it before, in or after.
      next = { id: drag.id, over, zone: el.dataset.tchip !== undefined ? "inside" : y < 0.3 ? "before" : y > 0.7 ? "after" : "inside" };
    }
    if (next.over !== drag.over || next.zone !== drag.zone) setDrag(next);
  };
  const endDrag = () => {
    const d = drag;
    setDrag(null);
    const me = d && tree.find((n) => n.id === d.id);
    const target = d && tree.find((n) => n.id === d.over);
    if (!d || !me || !target) return;
    const land = (x: Tree): Tree => {
      if (d.zone === "inside") return placeNode(x, d.id, target.id, null);
      const sibs = childrenOf(x, target.parent).filter((n) => n.id !== d.id);
      const i = sibs.findIndex((n) => n.id === target.id);
      return placeNode(x, d.id, target.parent, d.zone === "before" ? target.id : (sibs[i + 1]?.id ?? null));
    };
    const moved = land(tree) !== tree;
    // The only move that's refused between two real branches is one that would go too deep.
    setMsg(!moved && me.parent !== (d.zone === "inside" ? target.id : target.parent) ? "practice.tree.deep" : null);
    if (!moved) return;
    setTree(land);
    if (d.zone === "inside") setOpen((o) => o.add(target.id));
  };
  const dropLook = (id: string): { className: string; style?: { boxShadow: string } } => {
    if (drag?.id === id) return { className: "opacity-40" };
    if (drag?.over !== id) return { className: "" };
    if (drag.zone === "inside") return { className: "bg-brand/20 outline outline-2 outline-brand" };
    return { className: "", style: { boxShadow: `0 ${drag.zone === "before" ? "-3px" : "3px"} 0 0 var(--color-brand)` } };
  };
  const ideasFor = (n: TreeNode | null): string[] => {
    if (!n || (n.parent && !n.icon)) return [];
    const have = new Set(childrenOf(tree, n.id).map((c) => c.title.toLowerCase()));
    return [...AREAS, ...MORE_AREAS].map((a) => t(a)).filter((a) => !have.has(a.toLowerCase())).slice(0, 6);
  };
  const addForm = (parent: TreeNode | null) => (
    <div className="flex flex-col gap-2">
      <AddForm
        key={parent?.id ?? "top"}
        placeholder={parent ? t("practice.tree.addPh", { name: parent.title }) : t("practice.tree.ownPh")}
        ideas={ideasFor(parent)}
        onAdd={(title) => add(parent?.id ?? "", title)}
        onClose={() => setAdding(null)}
        onCharacter={parent && pathTo(tree, parent.id).length < TREE.depth ? () => setPicking(parent.id) : undefined}
      />
      {parent && picking === parent.id && <CharacterPicker onPick={(g, k) => addWho(parent.id, g, k)} onClose={() => setPicking(null)} />}
    </div>
  );

  const rows = (parent: string, depth: number) => {
    const kids = childrenOf(tree, parent);
    return (
      <ul className={depth ? "ml-3 flex flex-col border-l border-line pl-2" : "flex flex-col"}>
        {kids.map((n) => {
          const count = childrenOf(tree, n.id).length;
          const isOpen = open.has(n.id);
          const picked = sel === n.id;
          const look = dropLook(n.id);
          const run = n.routine ? p.doc.routines.find((r) => r.id === n.routine) : undefined;
          return (
            <li key={n.id} className="flex flex-col gap-1 py-0.5">
              <div data-tid={n.id} style={look.style} className={`flex items-center gap-1 rounded px-1 ${picked ? "bg-brand/10" : ""} ${look.className}`}>
                <span
                  className="flex h-7 w-5 shrink-0 cursor-grab touch-none select-none items-center justify-center text-muted hover:text-brand"
                  title={t("practice.tree.drag")}
                  aria-hidden="true"
                  onPointerDown={(e) => startDrag(e, n.id)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={() => setDrag(null)}
                >
                  <UiIcon name="grip" />
                </span>
                <button
                  type="button"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-lg leading-none text-muted hover:bg-surface disabled:opacity-40"
                  aria-expanded={count ? isOpen : undefined}
                  aria-label={t(isOpen ? "practice.tree.hide" : "practice.tree.show", { name: n.title })}
                  disabled={!count}
                  onClick={() => setOpen((s) => (isOpen ? s.delete(n.id) : s.add(n.id)))}
                >
                  {count ? (isOpen ? <UiIcon name="chevronDown" /> : <UiIcon name="chevronRight" />) : "·"}
                </button>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
                  aria-pressed={picked}
                  onClick={() => {
                    setSel(picked ? null : n.id);
                    setAdding(null);
                    setPicking(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowRight" && count) setOpen((s) => s.add(n.id));
                    if (e.key === "ArrowLeft") setOpen((s) => s.delete(n.id));
                  }}
                >
                  <Icon icon={n.icon} size={20} />
                  <Dot mark={n.mark} label={t(MARK_NAME[n.mark])} />
                  <span className="min-w-0">
                    <span className="break-words font-semibold">{n.title}</span>
                    {n.note && !picked && <span className="block truncate text-meta text-muted">{n.note.split("\n")[0]}</span>}
                  </span>
                </button>
                {run && (
                  <Link href={`/practice/session?start=${run.id}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-brand hover:bg-surface" aria-label={t("practice.tree.routineStart", { name: run.name })} title={t("practice.tree.routineStart", { name: run.name })}>
                    <UiIcon name="triangleRight" />
                  </Link>
                )}
                {count > 0 && <span className="shrink-0 text-meta text-muted tabular-nums">{count}</span>}
              </div>
              {picked && (
                <div className="ml-8">
                  <NodePanel
                    key={n.id}
                    node={n}
                    tree={tree}
                    isPage={false}
                    onOpen={() => go(n.id)}
                    onAdd={() => {
                      setOpen((s) => s.add(n.id));
                      setAdding(n.id);
                    }}
                    onGone={() => setSel(null)}
                  />
                </div>
              )}
              {adding === n.id && <div className="ml-8">{addForm(n)}</div>}
              {isOpen && count > 0 && rows(n.id, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  };

  const hits = findIn(tree, query);
  const matches = hits ? tree.filter((n) => `${n.title}\n${n.note}`.toLowerCase().includes(query.trim().toLowerCase())) : [];
  const tops = childrenOf(tree, "");
  const inside = at ? [...under(tree, at.id)] : [];
  const here = at ? pathTo(tree, at.id) : [];

  return (
    <div className="flex flex-col gap-4">
      <SharedBranchCard onAdded={(id) => go(id)} />
      <section aria-labelledby="tree" className="card flex flex-col gap-3 p-4">
        <div>
          <h2 id="tree" className="font-bold">{t("practice.tree.title")}</h2>
          <p className="text-sm text-muted">{t("practice.tree.body")}</p>
        </div>
        {tree.length > 0 && (
          <input type="search" className="field py-1" value={query} placeholder={t("practice.tree.search")} aria-label={t("practice.tree.search")} onChange={(e) => setQuery(e.target.value)} />
        )}
        {msg && <p className="text-meta text-danger" role="alert">{t(msg)}</p>}

        {hits ? (
          matches.length ? (
            <ul className="flex flex-col divide-y divide-line">
              {matches.map((n) => {
                const path = pathTo(tree, n.id);
                return (
                  <li key={n.id}>
                    <button type="button" className="flex w-full items-center gap-1.5 py-2 text-left hover:bg-surface" onClick={() => reveal(n.id)}>
                      <Icon icon={path[0].icon} size={20} />
                      <span className="min-w-0">
                        <span className="block break-words text-sm">
                          {path.slice(0, -1).map((x) => <Fragment key={x.id}>{x.title} <UiIcon name="chevronRight" /> </Fragment>)}
                          <span className="font-semibold">{n.title}</span>
                        </span>
                        {n.note && <span className="block truncate text-meta text-muted">{n.note.split("\n")[0]}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t("practice.tree.noMatch")}</p>
          )
        ) : (
          <>
            {/* The top of the tree: every character a click away, wherever you are. */}
            <nav aria-label={t("practice.tree.title")} className="flex flex-wrap gap-1.5">
              {tops.map((n) => (
                <button key={n.id} type="button" data-tid={n.id} data-tchip="" aria-current={here[0]?.id === n.id ? "page" : undefined} className={`chip flex items-center gap-1.5 ${drag?.over === n.id ? "outline outline-2 outline-brand" : ""}`} onClick={() => go(n.id)}>
                  <Icon icon={n.icon} size={20} />
                  {n.title}
                </button>
              ))}
              <button
                type="button"
                className="chip"
                aria-expanded={picking === ""}
                onClick={() => {
                  setPicking(picking === "" ? null : "");
                  setAdding(null);
                }}
              >
                + {t("practice.tree.addChar")}
              </button>
              <button
                type="button"
                className="chip"
                aria-expanded={adding === ""}
                onClick={() => {
                  setAdding(adding === "" ? null : "");
                  setPicking(null);
                }}
              >
                + {t("practice.tree.addOwn")}
              </button>
            </nav>
            {picking === "" && <CharacterPicker onPick={(g, k) => addWho("", g, k)} onClose={() => setPicking(null)} />}
            {adding === "" && addForm(null)}
            {!tree.length && picking !== "" && adding !== "" && <p className="text-sm text-muted">{t("practice.tree.empty")}</p>}
          </>
        )}
      </section>

      {!hits && at && (
        <section aria-labelledby="branch" className="card flex flex-col gap-3 p-4">
          {here.length > 1 && (
            <nav aria-label={t("practice.tree.path")} className="flex flex-wrap items-center gap-1 text-meta">
              {here.slice(0, -1).map((n) => (
                <span key={n.id} className="flex items-center gap-1">
                  <button type="button" className="link" onClick={() => go(n.id)}>{n.title}</button>
                  <span aria-hidden="true" className="text-muted"><UiIcon name="chevronRight" /></span>
                </span>
              ))}
            </nav>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="branch" className="flex min-w-0 items-center gap-2 text-lg font-bold">
              <Icon icon={at.icon} size={32} />
              <Dot mark={at.mark} label={t(MARK_NAME[at.mark])} />
              <span className="min-w-0 break-words">{at.title}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {markCounts(tree, at.id).map((n, i) =>
                n ? (
                  <span key={i} className="flex items-center gap-1 text-meta text-muted">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border border-black/30" style={{ background: MARK_COLOR[i + 1] }} aria-hidden="true" />
                    {t(MARK_NAME[i + 1])} {n}
                  </span>
                ) : null,
              )}
              <button type="button" className="btn btn-sm btn-ghost" aria-pressed={sel === at.id} onClick={() => setSel(sel === at.id ? null : at.id)}><UiIcon name="edit" /> {t("practice.tree.edit")}</button>
            </div>
          </div>
          {at.note && sel !== at.id && <p className="whitespace-pre-wrap break-words text-sm text-muted">{at.note}</p>}
          {sel === at.id && <NodePanel key={at.id} node={at} tree={tree} isPage onOpen={() => {}} onAdd={() => setAdding(at.id)} onGone={() => go(at.parent)} />}

          {inside.length > 0 && (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("practice.tree.view")}>
              {(["list", "flow"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} title={v === "flow" ? t("practice.tree.flow.tip") : undefined} className="chip chip-sm" onClick={() => setView(v)}>
                  {v === "list" ? <UiIcon name="menu" /> : <UiIcon name="flow" />} {t(v === "list" ? "practice.tree.view.list" : "practice.tree.view.flow")}
                </button>
              ))}
            </div>
          )}
          {view === "list" && inside.length > childrenOf(tree, at.id).length && (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen((s) => inside.forEach((id) => s.add(id)))}><UiIcon name="chevronDown" /> {t("practice.tree.expand")}</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen((s) => inside.forEach((id) => s.delete(id)))}><UiIcon name="chevronRight" /> {t("practice.tree.collapse")}</button>
            </div>
          )}
          {view === "flow" && inside.length > 0 ? <TreeFlow key={at.id} tree={tree} id={at.id} onGo={go} /> : rows(at.id, 0)}
          {adding === at.id
            ? addForm(at)
            : here.length < TREE.depth && (
                <button type="button" className="btn btn-sm btn-outline self-start" disabled={!treeRoom(tree)} onClick={() => setAdding(at.id)}>
                  + {t("practice.tree.addUnder")}
                </button>
              )}
        </section>
      )}
    </div>
  );
}
