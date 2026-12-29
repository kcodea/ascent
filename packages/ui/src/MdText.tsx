/** `**bold**` card words as React nodes, no HTML strings. */
export function MdText({ text }: { text: string }) {
  return <>{text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}
