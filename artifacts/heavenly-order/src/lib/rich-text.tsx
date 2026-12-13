import { Fragment, type ReactNode } from "react";

/**
 * Renders single-asterisk spans like *khāshiʿah* as <em> italics.
 * Intentionally supports NO other markdown syntax.
 */
export function renderInlineItalics(text: string): ReactNode {
  if (!text || !text.includes("*")) return text;

  const parts: ReactNode[] = [];
  const regex = /\*([^*\n]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>,
      );
    }
    parts.push(<em key={key++}>{match[1]}</em>);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }

  return parts.length > 0 ? parts : text;
}
