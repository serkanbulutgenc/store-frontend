import {
  Children,
  isValidElement,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/** The tabs Content block. Every panel stays in the HTML. A hidden one is `until-found`, so the
 * browser's page search finds its text and `beforematch` opens its tab; a browser without that
 * simply hides it. Hand-written because Radix tabs hide panels their own way. */
export function ContentTabs({ labels, children }: { labels: string[]; children: ReactNode }) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panels = Children.toArray(children).filter(isValidElement);
  // After an edit in a preview there can be fewer tabs than before.
  const current = selected < labels.length ? selected : 0;

  function onKeyDown(e: KeyboardEvent) {
    const to = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: labels.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = (to + labels.length) % labels.length;
    setSelected(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="min-w-0 space-y-3">
      <div role="tablist" className="flex flex-wrap gap-x-1 border-b">
        {labels.map((label, i) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: titles may repeat, order is fixed
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-panel-${i}`}
            aria-selected={i === current}
            tabIndex={i === current ? 0 : -1}
            onClick={() => setSelected(i)}
            onKeyDown={onKeyDown}
            className="-mb-px min-w-0 max-w-full wrap-anywhere border-b-2 border-transparent px-3 py-2 text-left font-medium text-muted-foreground aria-selected:border-primary aria-selected:text-foreground"
          >
            {label}
          </button>
        ))}
      </div>
      {panels.map((panel, i) => (
        <Panel
          // biome-ignore lint/suspicious/noArrayIndexKey: as above
          key={i}
          id={`${id}-panel-${i}`}
          labelledBy={`${id}-tab-${i}`}
          hidden={i !== current}
          onFound={() => setSelected(i)}
        >
          {panel}
        </Panel>
      ))}
    </div>
  );
}

function Panel({
  id,
  labelledBy,
  hidden,
  onFound,
  children,
}: {
  id: string;
  labelledBy: string;
  hidden: boolean;
  onFound: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // React only knows `hidden` as on or off, so the value is set on the element itself.
  useLayoutEffect(() => {
    if (hidden) ref.current?.setAttribute("hidden", "until-found");
  });

  useEffect(() => {
    const el = ref.current;
    el?.addEventListener("beforematch", onFound);
    return () => el?.removeEventListener("beforematch", onFound);
  }, [onFound]);

  return (
    // No padding or border here: `until-found` would still draw them.
    <div
      ref={ref}
      role="tabpanel"
      id={id}
      aria-labelledby={labelledBy}
      tabIndex={hidden ? -1 : 0}
      hidden={hidden}
    >
      <div className="min-w-0 space-y-3 break-words">{children}</div>
    </div>
  );
}
