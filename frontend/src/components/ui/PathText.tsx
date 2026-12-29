/** A path that shows its file name first, and that breaks between folders. */
export function PathText({ path }: { path: string }) {
  const parts = path.split("/");
  const name = parts.pop();
  return (
    <span className="wrap-anywhere font-mono text-[12px]">
      {parts.map((part, index) => <span key={index} className="text-secondary">{part}/<wbr /></span>)}
      <span className="text-text">{name}</span>
    </span>
  );
}
