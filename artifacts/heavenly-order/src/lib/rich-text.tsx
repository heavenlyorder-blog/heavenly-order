import { Fragment, type ReactNode } from "react";

const honorificPattern = /([ﷺﷻ])/gu;

export function renderTextWithQuranicSymbols(text: string): ReactNode {
  if (!text || !/[ﷺﷻ]/u.test(text)) return text;

  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  honorificPattern.lastIndex = 0;

  while ((match = honorificPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>,
      );
    }
    parts.push(
      <bdi
        key={key++}
        lang="ar"
        dir="rtl"
        className="quranic-honorific"
      >
        {match[0]}
      </bdi>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }

  return parts;
}

/**
 * Renders single-asterisk spans like *khāshiʿah* as <em> italics.
 * Intentionally supports NO other markdown syntax.
 */
export function renderInlineItalics(text: string): ReactNode {
  if (!text) return text;
  if (!text.includes("*")) return renderTextWithQuranicSymbols(text);

  const parts: ReactNode[] = [];
  const regex = /\*([^*\n]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <Fragment key={key++}>
          {renderTextWithQuranicSymbols(text.slice(lastIndex, match.index))}
        </Fragment>,
      );
    }
    parts.push(
      <em key={key++} className="quran-transliteration">
        {renderTextWithQuranicSymbols(match[1])}
      </em>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(
      <Fragment key={key++}>
        {renderTextWithQuranicSymbols(text.slice(lastIndex))}
      </Fragment>,
    );
  }

  return parts.length > 0 ? parts : renderTextWithQuranicSymbols(text);
}
