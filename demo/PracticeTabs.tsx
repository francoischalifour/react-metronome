import { useState, type ReactNode } from 'react';

const tabs = [
  { name: 'Drills', path: 'M3 16V4 M9 16V9 M15 16V6 M21 16V11' },
  // Two accent marks (>).
  { name: 'Accents', path: 'M3 5l8 5-8 5M13 5l8 5-8 5' },
  { name: 'Rhythm', path: 'M1 11h5l3-8 5 15 3-7h6' },
  {
    name: 'Session',
    path: 'M12 5a7 7 0 1 1 0 14 7 7 0 1 1 0-14M10 1h4m-2 8v3l3 1',
  },
] as const;

export function PracticeTabs({ children }: { children: ReactNode[] }) {
  const [active, setActive] = useState(0);
  return (
    <>
      <div
        className="practice-tabs"
        role="tablist"
        aria-label="Practice settings"
      >
        {tabs.map(({ name, path }, i) => (
          <button
            key={name}
            id={'tab-' + name}
            role="tab"
            aria-selected={active === i}
            aria-controls={'panel-' + name}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={event => {
              const last = tabs.length - 1;
              const navigation: Record<string, number> = {
                Home: 0,
                End: last,
                ArrowRight: (i + 1) % tabs.length,
                ArrowLeft: (i + last) % tabs.length,
              };
              const next = navigation[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setActive(next);
              event.currentTarget.parentElement
                ?.querySelectorAll('button')
                [next]?.focus();
            }}
          >
            <svg
              aria-hidden="true"
              width="24"
              height="20"
              viewBox="0 0 24 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d={path} />
            </svg>
            {name}
          </button>
        ))}
      </div>
      {tabs.map(({ name }, i) => (
        <div
          key={name}
          role="tabpanel"
          id={'panel-' + name}
          aria-labelledby={'tab-' + name}
          hidden={active !== i}
        >
          {children[i]}
        </div>
      ))}
    </>
  );
}
