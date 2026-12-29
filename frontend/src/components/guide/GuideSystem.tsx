import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useWorkspace } from "../../workspace/useWorkspace";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

type GuideId = "chat" | "explore" | "dashboard" | "graph-details" | "map" | "graph" | "insights" | "compare";
type GuideStatus = "completed" | "skipped";

interface GuideStep {
  title: string;
  description: string;
  target: string;
}

interface GuideDefinition {
  id: GuideId;
  label: string;
  steps: GuideStep[];
}

interface TargetBounds {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

interface ActiveGuide {
  id: GuideId;
  locationKey: string;
}

interface MeasuredTarget {
  step: GuideStep;
  bounds: TargetBounds | null;
}

const STORAGE_KEY = "unfold:guide-status:v1";
const GUIDES: Record<GuideId, GuideDefinition> = {
  chat: {
    id: "chat",
    label: "Ask Unfold",
    steps: [
      {
        title: "Ask about the code",
        description: "The open file is attached to your question. In the source you can also select lines, or ask about one function.",
        target: "chat-input",
      },
      {
        title: "Know what is sent",
        description: "Parts of matching files go to an AI service. Open this to read the exact text first. Values that look like secrets are hidden.",
        target: "chat-context",
      },
    ],
  },
  explore: {
    id: "explore",
    label: "Guided exploration",
    steps: [
      {
        title: "A way through the project",
        description: "Every step comes from the files and imports of this project. Go in any order and skip what you like.",
        target: "explore-steps",
      },
    ],
  },
  dashboard: {
    id: "dashboard",
    label: "Overview",
    steps: [
      {
        title: "What this project is",
        description: "The name, the exact version that was analyzed, and what the project says about itself.",
        target: "dashboard-intro",
      },
      {
        title: "Where to start",
        description: "The README and the files that most likely start the program. Select one to read it next to this page.",
        target: "dashboard-start",
      },
      {
        title: "Move around Unfold",
        description: "Overview, graph, guided exploration and insights are here. Files shows or hides the file list. Ask is in the bar at the top.",
        target: "app-navigation",
      },
    ],
  },
  map: {
    id: "map",
    label: "Folder map",
    steps: [
      {
        title: "What depends on what",
        description: "An arrow points from a folder to what it uses, and the number counts the imports. Select a folder or an arrow.",
        target: "graph-area",
      },
      {
        title: "Down to the line",
        description: "This list has the same connections. A folder leads to what it uses, that leads to the imports, and each import to its line of source.",
        target: "map-list",
      },
      {
        title: "Two more views",
        description: "The file graph draws every file. Functions & classes shows calls and inheritance in Python code.",
        target: "graph-views",
      },
    ],
  },
  graph: {
    id: "graph",
    label: "Graph",
    steps: [
      {
        title: "Files and their arrows",
        description: "Select a file to see its connections. Click an arrow to open the line of source behind it. A dashed arrow in the file graph is a guess.",
        target: "graph-area",
      },
      {
        title: "Less at once",
        description: "With a file selected, Focus shows only what is near it. Impact shows every file that a change could affect.",
        target: "graph-scope",
      },
      {
        title: "Find, filter and save",
        description: "Search for a file, hide types of files, read the legend, or save the picture as it is now.",
        target: "graph-tools",
      },
    ],
  },
  insights: {
    id: "insights",
    label: "Insights",
    steps: [
      {
        title: "Worth a look, not a score",
        description: "Every point names its files and says what to keep in mind. You can save all of them as a report, or compare two versions of the project.",
        target: "insights-intro",
      },
    ],
  },
  compare: {
    id: "compare",
    label: "Compare versions",
    steps: [
      {
        title: "Choose two versions",
        description: "Pick an older version of this project. Below, you see which files and imports were added, removed or changed since then.",
        target: "compare-versions",
      },
    ],
  },
  "graph-details": {
    id: "graph-details",
    label: "File panel",
    steps: [
      {
        title: "What you can do",
        description: "Read the source, show only the files around this one in the graph, or trace how it reaches another file.",
        target: "details-actions",
      },
      {
        title: "Five views of a file",
        description: "Relations lists imports. Impact lists what could be affected by a change. Trace finds the path between two files. Details has the AI summary.",
        target: "details-views",
      },
      {
        title: "Follow the connections",
        description: "Click a file in a list to open it. These are static relationships, not proof of what happens while the program runs.",
        target: "details-content",
      },
    ],
  },
};

function readStatuses(): Partial<Record<GuideId, GuideStatus>> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        ([id, status]) =>
          id in GUIDES && (status === "completed" || status === "skipped"),
      ),
    ) as Partial<Record<GuideId, GuideStatus>>;
  } catch {
    return {};
  }
}

export function GuideButton() {
  const { pathname, key: locationKey } = useLocation();
  const { fileId, panel, mode } = useWorkspace();
  const [menuLocationKey, setMenuLocationKey] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<ActiveGuide | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [statuses, setStatuses] = useState(readStatuses);
  const [notice, setNotice] = useState("");
  const [measuredTarget, setMeasuredTarget] = useState<MeasuredTarget | null>(null);
  const card = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const menuOpen = menuLocationKey === locationKey;

  const availableGuides = useMemo(() => {
    const guides: GuideDefinition[] = [];
    if (panel === "chat") guides.push(GUIDES.chat);
    if (pathname.endsWith("/explore")) guides.push(GUIDES.explore);
    if (pathname.endsWith("/dashboard")) guides.push(GUIDES.dashboard);
    if (pathname.endsWith("/graph") && fileId && panel === "details") guides.push(GUIDES["graph-details"]);
    if (pathname.endsWith("/graph")) guides.push(mode === "overview" ? GUIDES.map : GUIDES.graph);
    if (pathname.endsWith("/insights")) guides.push(GUIDES.insights);
    if (pathname.endsWith("/compare")) guides.push(GUIDES.compare);
    return guides;
  }, [fileId, mode, panel, pathname]);

  const activeGuide =
    activeRun?.locationKey === locationKey ? GUIDES[activeRun.id] : null;
  const step = activeGuide?.steps[stepIndex] ?? null;
  const targetBounds =
    step && measuredTarget?.step === step ? measuredTarget.bounds : null;

  const finishGuide = useCallback((status: GuideStatus) => {
    if (activeGuide) {
      const updated = { ...statuses, [activeGuide.id]: status };
      setStatuses(updated);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        setNotice("Guide progress could not be saved in this browser.");
      }
    }
    setActiveRun(null);
    setMeasuredTarget(null);
  }, [activeGuide, statuses]);

  function startGuide(id: GuideId) {
    setNotice("");
    setMenuLocationKey(null);
    setStepIndex(0);
    setMeasuredTarget(null);
    setActiveRun({ id, locationKey });
  }

  function openGuideMenu() {
    setNotice("");
    if (availableGuides.length === 0) {
      setMenuLocationKey(null);
      setNotice("No guide available for this section yet.");
      return;
    }
    if (availableGuides.length === 1) {
      startGuide(availableGuides[0].id);
      return;
    }
    setMenuLocationKey((current) => current === locationKey ? null : locationKey);
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!step) return;
    let observer: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    let target: Element | null = null;

    const updateBounds = () => {
      if (!target) return;
      const rect = target.getBoundingClientRect();
      setMeasuredTarget({
        step,
        bounds: {
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
        },
      });
    };

    const connectTarget = () => {
      const candidate = document.querySelector(`[data-guide-target="${step.target}"]`);
      if (!candidate) {
        return false;
      }
      target = candidate;
      target.classList.add("unfold-guide-highlight");
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      updateBounds();
      observer = new ResizeObserver(updateBounds);
      observer.observe(target);
      window.addEventListener("resize", updateBounds);
      document.addEventListener("scroll", updateBounds, true);
      return true;
    };

    if (!connectTarget()) {
      mutationObserver = new MutationObserver(() => {
        if (connectTarget()) mutationObserver?.disconnect();
      });
      mutationObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "data-guide-target", "style"],
        childList: true,
        subtree: true,
      });
    }

    return () => {
      mutationObserver?.disconnect();
      target?.classList.remove("unfold-guide-highlight");
      observer?.disconnect();
      window.removeEventListener("resize", updateBounds);
      document.removeEventListener("scroll", updateBounds, true);
    };
  }, [step]);

  useEffect(() => {
    if (!activeGuide) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (isEditing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        finishGuide("skipped");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (stepIndex === activeGuide.steps.length - 1) finishGuide("completed");
        else setStepIndex((current) => current + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setStepIndex((current) => Math.max(0, current - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeGuide, finishGuide, stepIndex]);

  // The keyboard follows the tour, and goes back to where it started.
  const running = Boolean(activeGuide);
  useEffect(() => {
    if (!running) return;
    const button = opener.current;
    card.current?.focus();
    return () => button?.focus();
  }, [running]);

  const popupStyle = getPopupStyle(targetBounds);

  return (
    <div className="relative">
      <Button
        ref={opener}
        aria-haspopup={availableGuides.length > 1 ? "menu" : undefined}
        aria-expanded={menuOpen}
        variant="ghost"
        className="max-md:px-2"
        aria-label="Guide"
        title="Guide"
        onClick={openGuideMenu}
      >
        <Compass size={14} />
        <span className="hidden md:inline">Guide</span>
      </Button>
      {menuOpen ? (
        <div
          role="menu"
          aria-label="Choose a guide"
          className="absolute right-0 top-full z-[120] mt-2 w-56 overflow-hidden rounded-card border border-border bg-surface p-1.5 shadow-floating"
        >
          <p className="px-2 py-1.5 text-[11px] text-muted">Choose a guide</p>
          {availableGuides.map((guide) => (
            <button
              key={guide.id}
              type="button"
              role="menuitem"
              onClick={() => startGuide(guide.id)}
              className="flex w-full items-center justify-between rounded-control px-2 py-2 text-left text-[12px] text-text hover:bg-surface-hover"
            >
              <span>{guide.label}</span>
              {statuses[guide.id] ? (
                <span className="flex items-center gap-1 text-[11px] text-secondary">
                  <Check size={11} /> {statuses[guide.id]}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="absolute right-0 top-full z-[120] mt-2 w-64 rounded-card border border-border bg-surface px-3 py-2 text-[12px] text-secondary shadow-floating">
          {notice}
        </div>
      ) : null}
      {activeGuide && step
        ? createPortal(
            <div className="fixed inset-0 z-[100]">
              {targetBounds ? (
                <>
                  <div className="guide-shade" style={{ top: 0, left: 0, right: 0, height: Math.max(0, targetBounds.top - 8) }} />
                  <div className="guide-shade" style={{ top: Math.max(0, targetBounds.top - 8), left: 0, width: Math.max(0, targetBounds.left - 8), height: targetBounds.bottom - targetBounds.top + 16 }} />
                  <div className="guide-shade" style={{ top: Math.max(0, targetBounds.top - 8), left: targetBounds.right + 8, right: 0, height: targetBounds.bottom - targetBounds.top + 16 }} />
                  <div className="guide-shade" style={{ top: targetBounds.bottom + 8, left: 0, right: 0, bottom: 0 }} />
                  <div
                    className="fixed z-[101] cursor-default"
                    aria-hidden="true"
                    style={{
                      top: Math.max(0, targetBounds.top - 6),
                      left: Math.max(0, targetBounds.left - 6),
                      width: Math.min(window.innerWidth, targetBounds.right + 6) - Math.max(0, targetBounds.left - 6),
                      height: Math.min(window.innerHeight, targetBounds.bottom + 6) - Math.max(0, targetBounds.top - 6),
                    }}
                  />
                </>
              ) : (
                <div className="guide-shade inset-0" />
              )}
              <section
                ref={card}
                tabIndex={-1}
                role="dialog"
                aria-labelledby="guide-step-title"
                aria-describedby="guide-step-text"
                className="guide-card fixed z-[110] flex max-h-[min(70vh,560px)] w-[min(420px,calc(100vw-32px))] flex-col overflow-y-auto rounded-dialog border border-border bg-surface p-4 shadow-floating sm:p-5"
                style={popupStyle}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[12px] text-accent">
                      Step {stepIndex + 1} of {activeGuide.steps.length} · {activeGuide.label}
                    </p>
                    <h2 id="guide-step-title" className="mt-2 text-base font-semibold text-text">
                      {step.title}
                    </h2>
                  </div>
                  <IconButton label="Close tour" onClick={() => finishGuide("skipped")}>
                    <X size={16} />
                  </IconButton>
                </div>
                <p id="guide-step-text" aria-live="polite" className="mt-2 text-[13px] leading-5 text-secondary">{step.description}</p>
                {!targetBounds ? (
                  <p role="status" className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-[12px] leading-4 text-warning">
                    This item is not available in the current view. Continue to the next step or close the guide.
                  </p>
                ) : null}
                <div className="mt-4 flex items-center justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => finishGuide("skipped")}>
                      Skip tour
                    </Button>
                    <Button
                      size="sm"
                      disabled={stepIndex === 0}
                      onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
                    >
                      <ArrowLeft size={12} /> Back
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        if (stepIndex === activeGuide.steps.length - 1) finishGuide("completed");
                        else setStepIndex((current) => current + 1);
                      }}
                    >
                      {stepIndex === activeGuide.steps.length - 1 ? "Finish" : "Next"}
                      {stepIndex === activeGuide.steps.length - 1 ? <Check size={12} /> : <ArrowRight size={12} />}
                    </Button>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function getPopupStyle(bounds: TargetBounds | null): CSSProperties {
  if (window.innerWidth < 760 || !bounds) {
    if (!bounds) return { left: 16, right: 16, bottom: 16 };
    if (bounds.top > window.innerHeight * 0.55) {
      return { left: 16, right: 16, bottom: window.innerHeight - bounds.top + 16 };
    }
    return {
      left: 16,
      right: 16,
      top: Math.min(bounds.bottom + 16, window.innerHeight * 0.3),
    };
  }
  const width = Math.min(420, window.innerWidth - 32);
  const gap = 18;
  let left = bounds.right + gap;
  if (left + width > window.innerWidth - 16) left = bounds.left - width - gap;
  if (left < 16 || left + width > window.innerWidth - 16) left = (window.innerWidth - width) / 2;
  const top = Math.max(16, Math.min(bounds.top, window.innerHeight - 360));
  return { left, top };
}
