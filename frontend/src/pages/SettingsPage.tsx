import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../components/layout/useSession";
import { useRepositories } from "../components/library/useRepositories";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { useTheme } from "../context/ThemeContext";
import { api } from "../services/api";
import { signOut } from "../services/signOut";
import { FONT_SIZES, usePanelStore } from "../workspace/usePanelStore";

const THEMES = [{ value: "system", label: "Like the system" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] as const;
const VIEWS = [{ value: "auto", label: "By size" }, { value: "overview", label: "Folders" }, { value: "files", label: "Files" }, { value: "symbols", label: "Functions" }] as const;
const DIRECTIONS = [{ value: "right", label: "Left to right" }, { value: "down", label: "Top to bottom" }] as const;

export function SettingsPage() {
  const { preference, setPreference } = useTheme();
  const { lessMotion, fontSize, wrapLines, startView, graphDirection, minimap, set, reset } = usePanelStore();
  const { user, error: sessionError } = useSession();
  const { repos } = useRepositories();
  const [ai, setAi] = useState<{ gemma_configured: boolean; model: string } | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.health().then((health) => { if (active) setAi(health); }, () => undefined);
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-[13px] sm:px-6">
      <div>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="mt-0.5 text-secondary">Appearance, source and graph choices are kept in this browser and work at once.</p>
      </div>
      <Section title="Appearance">
        <Row name="Theme"><SegmentedControl label="Theme" options={THEMES} value={preference} onChange={setPreference} /></Row>
        <Check name="Less motion" note="The graph jumps instead of gliding. Your system setting for less motion always counts too." checked={lessMotion} onChange={(value) => set({ lessMotion: value })} />
      </Section>
      <Section title="Source">
        <Row name="Text size">
          <select aria-label="Text size" value={fontSize} onChange={(event) => set({ fontSize: Number(event.target.value) })} className="h-8 rounded-control border border-input bg-surface px-2">
            {FONT_SIZES.map((size) => <option key={size} value={size}>{size} px</option>)}
          </select>
        </Row>
        <Check name="Wrap long lines" checked={wrapLines} onChange={(value) => set({ wrapLines: value })} />
      </Section>
      <Section title="Graph">
        <Row name="First view of a project" note="“By size” shows files for small projects, and folders for larger ones and on phones. A project you opened before keeps its last view."><SegmentedControl label="First view of a project" options={VIEWS} value={startView} onChange={(value) => set({ startView: value })} /></Row>
        <Row name="Direction" note="Projects with more than 500 files always use a grid."><SegmentedControl label="Direction" options={DIRECTIONS} value={graphDirection} onChange={(value) => set({ graphDirection: value })} /></Row>
        <Check name="Small overview map" checked={minimap} onChange={(value) => set({ minimap: value })} />
      </Section>
      <Section title="AI">
        <Row name="AI answers" note={ai?.gemma_configured ? `Model: ${ai.model}, run by Google.` : ai ? "Whoever runs this Unfold can turn them on with a Google AI key. Everything else works without them." : undefined}>
          <span role="status">{ai ? (ai.gemma_configured ? "Available" : "Not set up") : "Checking…"}</span>
        </Row>
        <p className="py-3 text-secondary">Nothing goes to the AI service until you ask a question or press a button for a summary. Then it gets your text and parts of matching files. Values that look like secrets are hidden first. In Ask Unfold you can read the exact text before you send it.</p>
      </Section>
      <Section title="Data">
        <Row name="Projects" note={user ? "Only your account can open them. They stay until you delete them." : "All guests of this Unfold share these projects. They stay until someone deletes them."}>
          <Link to="/repositories" className={buttonClass()}>{repos ? `Manage ${repos.length}` : "Manage"}</Link>
        </Row>
        <Row name="This browser" note="Resets these settings except the theme, and forgets panel sizes, open tabs, recent files and conversations. Projects are not touched.">
          <Button onClick={() => {
            if (!window.confirm("Reset settings, tabs, recent files and conversations in this browser?")) return;
            sessionStorage.clear();
            reset();
            setMessage("This browser was reset.");
          }}>Reset</Button>
        </Row>
        <p role="status" className={message ? "py-2 text-success" : ""}>{message}</p>
      </Section>
      <Section title="Account">
        {user ? (
          <Row name={user.name} note={user.provider === "github" ? "Signed in with GitHub. You can open your private and starred repositories." : "Signed in with Google. Sign in with GitHub instead to open private repositories."}>
            <Button onClick={() => { signOut().catch(() => setError("Could not sign out. Please try again.")); }}>Sign out</Button>
          </Row>
        ) : (
          <Row name={sessionError ? "Unknown" : user === null ? "Guest" : "Checking…"} note={sessionError || "Sign in to get your own project list."}><Link to="/login" className={buttonClass()}>Sign in</Link></Row>
        )}
        {error ? <p role="alert" className="py-2 text-danger">{error}</p> : null}
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-1 text-[14px] font-semibold">{title}</h2>
      <div className="divide-y divide-border rounded-card border border-border bg-surface px-4">{children}</div>
    </section>
  );
}

function Row({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words text-text">{name}</p>
        {note ? <p className="text-[12px] text-secondary">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Check({ name, note, checked, onChange }: { name: string; note?: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-3">
      <span>
        <span className="block text-text">{name}</span>
        {note ? <span id={id} className="block text-[12px] text-secondary">{note}</span> : null}
      </span>
      <input type="checkbox" aria-label={name} aria-describedby={note ? id : undefined} className="size-4 shrink-0 accent-accent" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
