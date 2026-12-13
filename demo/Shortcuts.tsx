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
      event.metaKey ||
      document.querySelector('dialog[open]')
    ) {
      return;
    }
    // The browser may dispatch the next key before the dialog's close event.
    const target =
      event.target instanceof Node && guide.current?.contains(event.target)
        ? document.body
        : event.target;
    if (
      !(target instanceof HTMLElement) ||
      target.isContentEditable ||
      target.closest('select,textarea,input:not([type=range])')
    ) {
      return;
    }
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
    if (target.closest('input, a')) return;
    if (event.key === ' ' && !event.shiftKey && !target.closest('button')) {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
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
        <h2 id="guide-title">Keyboard shortcuts</h2>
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
              <kbd>↑</kbd> <kbd>↓</kbd>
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
        <p>Hold Shift or Command while clicking − or + to adjust by 10 BPM.</p>
        <p>
          Space activates the focused button. Arrow keys adjust the focused
          slider or menu. Shortcuts pause while a menu has focus.
        </p>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={event => setEnabled(event.target.checked)}
          />{' '}
          Enable page shortcuts
        </label>
        <form method="dialog">
          <button className="key">Close</button>
        </form>
      </dialog>
    </>
  );
}
