// Shared section renderer for the pages that carry approved copy: one
// section's body, items, steps, table and image, with the markdown links the
// copy freezes rendered as real anchors.

import type { PageSection } from "@/lib/content";

export type SectionsProps = { sections: PageSection[] };

export function Prose({ text, className }: { text: string; className?: string }) {
  if (!text) return null;
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  if (parts.length === 1 && !className) return <p className="lead">{text}</p>;
  return (
    <p className={className || "lead"}>
      {parts.map((part, i) =>
        i % 3 === 0 ? (
          <span key={i}>{part}</span>
        ) : i % 3 === 1 ? (
          <a key={i} href={parts[i + 1]}>{part}</a>
        ) : null,
      )}
    </p>
  );
}

export function WithLinks({ text }: { text: string }) {
  if (!text) return null;
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  if (parts.length === 1) return <p>{text}</p>;
  return (
    <p>
      {parts.map((part, i) =>
        i % 3 === 0 ? (
          <span key={i}>{part}</span>
        ) : i % 3 === 1 ? (
          <a key={i} href={parts[i + 1]}>{part}</a>
        ) : null,
      )}
    </p>
  );
}

function InlineLinks({ text }: { text: string }) {
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 3 === 0 ? (
          <span key={i}>{part}</span>
        ) : i % 3 === 1 ? (
          <a key={i} href={parts[i + 1]}>{part}</a>
        ) : null,
      )}
    </>
  );
}

export function InlineRich({ text }: { text: string }) {
  // Inline renderer for frozen bodies: the markdown links the copy freeze
  // writes, plus its **bold** spans.
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 3 === 0 ? (
          <BoldSpans key={i} text={part} />
        ) : i % 3 === 1 ? (
          <a key={i} href={parts[i + 1]}>{part}</a>
        ) : null,
      )}
    </>
  );
}

function BoldSpans({ text }: { text: string }) {
  const chunks = text.split(/\*\*([^*]+)\*\*/g);
  return (
    <>
      {chunks.map((chunk, i) =>
        i % 2 === 1 ? <strong key={i}>{chunk}</strong> : <span key={i}>{chunk}</span>,
      )}
    </>
  );
}

// Section body renderer: the copy freeze writes \n\n paragraph breaks and
// \n-separated "- **bold.**" bullet lists; those render as paragraphs and
// ul.point-list with real strong/link elements instead of raw markers.
// Single-paragraph bodies keep WithLinks' shape, so pages whose copy has no
// markdown structure render exactly as before.
export function RichBody({ text }: { text: string }) {
  if (!text) return null;
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  const nodes: React.ReactNode[] = [];
  blocks.forEach((block, i) => {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((line) => /^[-•]\s+/.test(line))) {
      nodes.push(
        <ul className="point-list" key={i}>
          {lines.map((line, j) => (
            <li key={j}>
              <InlineRich text={line.replace(/^[-•]\s+/, "")} />
            </li>
          ))}
        </ul>,
      );
    } else {
      nodes.push(
        <p key={i}>
          <InlineRich text={block} />
        </p>,
      );
    }
  });
  return <>{nodes}</>;
}

export function SectionBody({ sections, single, midFigure, iconCards }: SectionsProps & { single: PageSection; midFigure?: React.ReactNode; iconCards?: React.ComponentType<{ className?: string }>[] }) {
  void sections;
  const s = single;
  return (
    <>
      <div className={s.aside ? "section-body split" : "section-body"}>
        <div className="section-main">
          <RichBody text={s.body} />
          {s.table ? (
          <div className="table-wrap">
            <table className="data-table">
              {s.table.caption ? <caption>{s.table.caption}</caption> : null}
              <thead>
                <tr>
                  {s.table.columns.map((col) => (
                    <th key={col} scope="col">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.table.rows.map((row) => (
                  <tr key={row.cells.join("|")}>
                    {row.cells.map((cell, i) =>
                      i === 0 ? (
                        <th key={i} scope="row">
                          {row.sourceUrl ? (
                            <a href={row.sourceUrl} rel="noopener noreferrer">{cell}</a>
                          ) : (
                            cell
                          )}
                        </th>
                      ) : (
                        <td key={i}>{cell}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {/* A checked date is only honest on outside data the table cites;
                rows without a sourceUrl are the site's own figures. */}
            {s.table.lastCheckedAt && s.table.rows.some((row) => row.sourceUrl) ? (
              <p className="table-note">
                Checked <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>.{" "}
                Each competitor links the page its figures were read from.
              </p>
            ) : null}
          </div>
        ) : null}
        {s.image ? (
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.image.src} alt={s.image.alt} loading="lazy" />
            {s.image.caption ? <figcaption>{s.image.caption}</figcaption> : null}
          </figure>
        ) : null}
        {midFigure}
      </div>
      {s.aside ? (
        <aside className="section-aside">
          <h3>{s.aside.heading}</h3>
          <ul className="point-list">
            {s.aside.points.map((point) => (
              <li key={point}>
                <InlineLinks text={point} />
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
      {s.items?.length || s.steps?.length ? (
        <div className="list-grid">
          {s.items?.length ? (
            iconCards ? (
              <div className="why-grid">
                {s.items.map((item, i) => {
                  const Icon = iconCards[i % iconCards.length];
                  return (
                    <div className="why-card" key={item.title}>
                      <span className="why-icon" aria-hidden="true">
                        <Icon />
                      </span>
                      <h3>{item.title}</h3>
                      <WithLinks text={item.body} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <ul className="item-list">
                {s.items.map((item) => (
                  <li key={item.title}>
                    <h3>{item.title}</h3>
                    {item.points?.length ? (
                      <ul className="point-list">
                        {item.points.map((point) => (
                          <li key={point}>
                            <InlineLinks text={point} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <WithLinks text={item.body} />
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      ) : null}
      </div>
      {s.steps?.length ? (
        <ol className="hiw-grid step-list">
          {s.steps.map((step, i) => (
            <li key={step.title} className="hiw-card">
              <span className="hiw-num" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3>{step.title}</h3>
              <WithLinks text={step.body} />
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
