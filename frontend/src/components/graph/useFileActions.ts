import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { writePlace, type Place } from "../../workspace/address";
import { useWorkspace } from "../../workspace/useWorkspace";
import { NO_CHAT, useChat, type About } from "../chat/useChat";

/** What can be done with a file. The right-click menu in the graph and the file panel offer the same. */
export function useFileActions() {
  const { repoId = "" } = useParams();
  const [params] = useSearchParams();
  const { fileId, subject, from, to, show } = useWorkspace();
  const navigate = useNavigate();
  // On a phone the panel covers the graph, so it has to close to show it.
  const inGraph = (change: Partial<Place>) => {
    const panel = window.innerWidth < 768 ? { panel: null } : {};
    void navigate(`/r/${repoId}/graph?${writePlace(params, { mode: "files", ...change, ...panel })}`);
  };
  return {
    inGraph,
    openSource: (id: string, line?: number) => show({ fileId: id, panel: "source", line: line ?? null }),
    /** Opens the line that proves a connection. The graph and the lists stay with the file they are about. */
    openEvidence: (id: string, line?: number) => show({ fileId: id, subject: subject ?? fileId, panel: "source", line: line ?? null }),
    focus: (id: string) => inGraph({ fileId: id, focus: 1 }),
    showImpact: (id: string) => show({ fileId: id, panel: "details", section: "impact" }),
    /** Opens the chat with the code attached and a question filled in. Nothing is sent until the user does it. */
    ask: (about: About, question: string) => {
      const { chats, set } = useChat.getState();
      set(repoId, { about, without: null, draft: (chats[repoId] ?? NO_CHAT).draft.trim() || question });
      show({ fileId: about.fileId, panel: "chat" });
    },
    traceFrom: (id: string) => show({ fileId: id, panel: "details", section: "trace", from: id, to: to === id ? null : to }),
    traceTo: (id: string) => show({ fileId: id, panel: "details", section: "trace", from: from === id ? null : from, to: id }),
  };
}
