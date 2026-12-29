import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { apiUrl } from "../../services/api";
import { readEvents, type SentFile } from "./stream";

/** What a question is about, besides the whole project. */
export interface About {
  fileId: string;
  lines?: [number, number];
  /** The files of a traced path, in order. */
  path?: string[];
}

export interface Message {
  role: "user" | "assistant";
  content: string;
  about?: About | null;
  files?: SentFile[];
  /** True until the answer has ended. */
  pending?: boolean;
  /** Why the answer is not complete. */
  problem?: string;
  stopped?: boolean;
}

interface Chat {
  messages: Message[];
  draft: string;
  about: About | null;
  /** The open file that should not be sent. */
  without: string | null;
}

interface ChatState {
  chats: Record<string, Chat>;
  busy: Record<string, boolean>;
  set: (repoId: string, change: Partial<Chat>) => void;
  send: (repoId: string, text: string, about: About | null) => Promise<void>;
  /** Asks the last question again. */
  retry: (repoId: string) => Promise<void>;
  stop: (repoId: string) => void;
  clear: (repoId: string) => void;
}

export const NO_CHAT: Chat = { messages: [], draft: "", about: null, without: null };
/** The answer may take long, but not without a sign of life. */
const SILENCE = 75_000;
const running = new Map<string, AbortController>();

export const requestBody = (text: string, about: About | null, history: Message[] = []) => JSON.stringify({
  message: text,
  selected_file_id: about?.fileId ?? null,
  lines: about?.lines ?? null,
  path_file_ids: about?.path ?? [],
  history: history.filter((message) => message.content).slice(-8).map(({ role, content }) => ({ role, content })),
});

/** The conversations of this browser tab. They live outside the panel, so an answer goes on when the panel is closed. */
export const useChat = create<ChatState>()(persist((set, get) => {
  const change = (repoId: string, next: Partial<Chat>) => set(({ chats }) => ({ chats: { ...chats, [repoId]: { ...NO_CHAT, ...chats[repoId], ...next } } }));
  const messagesOf = (repoId: string) => get().chats[repoId]?.messages ?? [];

  async function ask(repoId: string, history: Message[], question: Message) {
    if (running.has(repoId)) return;
    const controller = new AbortController();
    running.set(repoId, controller);
    let answer: Message = { role: "assistant", content: "", pending: true };
    const update = (next: Partial<Message>) => {
      // A cleared conversation stays empty.
      if (running.get(repoId) !== controller) return;
      answer = { ...answer, ...next };
      change(repoId, { messages: [...history, question, answer] });
    };
    set(({ busy }) => ({ busy: { ...busy, [repoId]: true } }));
    update({});
    let silent = false;
    let timer = 0;
    const listen = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        silent = true;
        controller.abort();
      }, SILENCE);
    };
    try {
      listen();
      const response = await fetch(apiUrl(`/api/repositories/${repoId}/chat`), {
        credentials: "include",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody(question.content, question.about ?? null, history),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null) as { detail?: unknown } | null;
        throw new Error(typeof body?.detail === "string" ? body.detail : `The question could not be sent (${response.status}).`);
      }
      let done = false;
      await readEvents(response.body, (event) => {
        listen();
        if (event.error) throw new Error(event.error);
        if (event.files) update({ files: event.files });
        if (event.text) update({ content: answer.content + event.text });
        if (event.done) done = true;
      });
      if (!done) throw new Error("The answer ended too early.");
      if (!answer.content.trim()) throw new Error("The AI service returned an empty answer.");
      update({ pending: false });
    } catch (reason) {
      const stopped = controller.signal.aborted && !silent;
      update({
        pending: false,
        stopped,
        problem: stopped ? "You stopped this answer."
          : silent ? "No answer came for over a minute."
          : reason instanceof TypeError ? "The connection was lost."
          : reason instanceof Error ? reason.message : "The answer failed.",
      });
    } finally {
      clearTimeout(timer);
      if (running.get(repoId) === controller) {
        running.delete(repoId);
        set(({ busy }) => ({ busy: { ...busy, [repoId]: false } }));
      }
    }
  }

  return {
    chats: {},
    busy: {},
    set: change,
    send: (repoId, text, about) => ask(repoId, messagesOf(repoId), { role: "user", content: text, about }),
    retry: (repoId) => {
      const messages = messagesOf(repoId);
      const last = messages.findLastIndex((message) => message.role === "user");
      return last < 0 ? Promise.resolve() : ask(repoId, messages.slice(0, last), messages[last]);
    },
    stop: (repoId) => running.get(repoId)?.abort(),
    clear: (repoId) => {
      const controller = running.get(repoId);
      running.delete(repoId);
      controller?.abort();
      set(({ busy }) => ({ busy: { ...busy, [repoId]: false } }));
      change(repoId, { messages: [] });
    },
  };
}, {
  name: "unfold:chat",
  // Only this tab, and only until it is closed.
  storage: createJSONStorage(() => sessionStorage),
  partialize: ({ chats }) => ({ chats }),
}));
