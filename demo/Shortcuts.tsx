import { useLayoutEffect, useEffectEvent, useRef } from 'react';

interface ShortcutsProps {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  toggle: () => void;
  stop: () => void;
  tap: () => void;
  adjust: (delta: number) => void;
}

export function Shortcuts({
  toggle,
  stop,
  tap,
  adjust,
  enabled,
  setEnabled,
}: ShortcutsProps) {
  const guide = useRef<HTMLDialogElement>(null);

  // WebKit can leave focus inside a closed dialog opened from the page body.
  function restoreFocus() {
    const focused = document.activeElement;
    if (
      focused instanceof HTMLElement &&
      !guide.current?.open &&
      guide.current?.contains(focused)
    ) {
      focused.blur();
    }
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      !enabled ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    // WebKit can deliver a key to the guide before its close handler runs.
    const target =
      event.target instanceof Node &&
      !guide.current?.open &&
      guide.current?.contains(event.target)
        ? document.body
        : event.target;
    if (
      !(target instanceof HTMLElement) ||
      target.isContentEditable ||
      target.closest(
        'textarea, input[type=text], option, [popover]:popover-open'
      )
    )
      return;

    // Space belongs to the transport even after adjusting a control.
    if (event.key === ' ' && !event.shiftKey) {
      if (
        target.matches(':is(select:open)') ||
        (guide.current?.open && target.matches('input'))
      )
        return;
      event.preventDefault();
      if (!event.repeat) toggle();
      return;
    }
    if (
      event.key === 'Enter' &&
      target.matches('input[type=checkbox], input[type=radio]')
    ) {
      event.preventDefault();
      if (!event.repeat) target.click();
      return;
    }
    if (document.querySelector('dialog[open]') || target.closest('select'))
      return;
    if (event.key === 'Escape') {
      stop();
      return;
    }
    if (event.key === '?' && !event.repeat) {
      event.preventDefault();
      guide.current?.showModal();
      return;
    }
    if (event.key.toLowerCase() === 't' && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) tap();
      return;
    }
    if (event.key === '+' || event.key === '-') {
      event.preventDefault();
      adjust(event.key === '+' ? 1 : -1);
      return;
    }
    if (target.closest('input, a')) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      adjust((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1));
    }
  });

  useLayoutEffect(() => {
    function keydown(event: KeyboardEvent) {
      handleKey(event);
    }
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, []);

  return (
    <>
      <button
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts"
        aria-haspopup="dialog"
        onClick={() => guide.current?.showModal()}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="14"
          viewBox="0 0 22 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <rect x="1" y="1" width="20" height="14" rx="2" />
          <path d="M4 5h14M4 8h14" strokeDasharray="2 2" />
          <path d="M7 11h8" />
        </svg>
        Shortcuts
      </button>
      <dialog ref={guide} aria-labelledby="guide-title" onClose={restoreFocus}>
        <form method="dialog">
          <h2 id="guide-title">Shortcuts</h2>
          <button className="key accent">Done</button>
        </form>
        <div className="guide">
          <dl>
            <div>
              <dt>Play or stop</dt>
              <dd>
                <kbd>Space</kbd>
              </dd>
            </div>
            <div>
              <dt>Stop or cancel</dt>
              <dd>
                <kbd>Esc</kbd>
              </dd>
            </div>
            <div>
              <dt>Tap tempo</dt>
              <dd>
                <kbd>T</kbd>
              </dd>
            </div>
            <div>
              <dt>Adjust by 1 BPM</dt>
              <dd>
                <kbd>+</kbd> <kbd>−</kbd> <kbd>↑</kbd> <kbd>↓</kbd>
              </dd>
            </div>
            <div>
              <dt>Adjust by 10 BPM</dt>
              <dd>
                <kbd>Shift</kbd> <kbd>↑</kbd> <kbd>↓</kbd>
              </dd>
            </div>
            <div>
              <dt>Show shortcuts</dt>
              <dd>
                <kbd>?</kbd>
              </dd>
            </div>
          </dl>
          <p>
            Hold − or + to repeat. Add Shift or Command while pressing to adjust
            by 10 BPM.
          </p>
          <p>
            Space plays or stops, even in Practice. Press Enter to use the
            focused control. Text fields and open menus keep their usual keys.
          </p>
          <label className="toggle">
            Enable page shortcuts
            <input
              type="checkbox"
              checked={enabled}
              onChange={event => setEnabled(event.target.checked)}
            />
          </label>
        </div>
      </dialog>
    </>
  );
}
