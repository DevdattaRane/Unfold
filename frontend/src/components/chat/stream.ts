export interface ChatEvent {
  text?: string;
  error?: string;
  done?: boolean;
  files?: SentFile[];
}

/** A part of a file that went to the AI service. */
export interface SentFile {
  id: string;
  path: string;
  why: string;
  first: number;
  last: number;
  total: number;
  /** Values that look like secrets were replaced. */
  hidden: boolean;
}

/** Reads server-sent events, also when one arrives in pieces. */
export async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: ChatEvent) => void) {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  const handle = (frame: string) => {
    const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
    if (data) onEvent(JSON.parse(data) as ChatEvent);
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";
    frames.forEach(handle);
  }
  handle(buffer);
}
