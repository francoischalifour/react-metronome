import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { maxTempo, minTempo } from './sessions';

const degreesPerBpm = 270 / (maxTempo - minTempo);

export function clampTempo(value: number) {
  return Math.min(maxTempo, Math.max(minTempo, value));
}

function angleFor(bpm: number) {
  return (bpm - minTempo) * degreesPerBpm - 135;
}

const scale = (
  <svg
    className="scale"
    viewBox="-100 -100 200 200"
    stroke="currentColor"
    aria-hidden="true"
  >
    {Array.from({ length: (maxTempo - minTempo) / 5 + 1 }, (_, index) => {
      const bpm = minTempo + index * 5;
      const major = bpm % 30 === 0;
      return (
        <line
          key={bpm}
          transform={`rotate(${angleFor(bpm)})`}
          y1={major ? -90 : -94}
          y2="-99"
          strokeWidth={major ? 1.5 : 1}
          vectorEffect="non-scaling-stroke"
        />
      );
    })}
  </svg>
);

interface DialProps {
  beatUnit: string;
  downbeat: number | undefined;
  bpm: number;
  onChange: (value: number) => void;
}

interface TempoControlsProps extends DialProps {
  adjust: (delta: number) => void;
}

export function TempoControls({
  bpm,
  beatUnit,
  onChange,
  adjust,
  downbeat,
}: TempoControlsProps) {
  return (
    <section className="tempo" aria-label="Tempo">
      <TempoButton direction={-1} disabled={bpm === minTempo} adjust={adjust} />
      <TempoDial
        beatUnit={beatUnit}
        downbeat={downbeat}
        bpm={bpm}
        onChange={onChange}
      />
      <TempoButton direction={1} disabled={bpm === maxTempo} adjust={adjust} />
    </section>
  );
}

function TempoButton({
  direction,
  disabled,
  adjust,
}: {
  direction: -1 | 1;
  disabled: boolean;
  adjust: (delta: number) => void;
}) {
  const increase = direction === 1;
  const [held, setHeld] = useState(0);
  const repeat = useEffectEvent((delta: number) => adjust(delta));

  function release() {
    setHeld(0);
  }

  useEffect(() => {
    if (!held) return;
    function tick() {
      repeat(held);
      timer = window.setTimeout(tick, 90);
    }
    let timer = disabled ? undefined : window.setTimeout(tick, 400);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [held, disabled]);

  function step(event: React.MouseEvent) {
    return direction * (event.shiftKey || event.metaKey ? 10 : 1);
  }

  return (
    <button
      className={increase ? 'key increase' : 'key decrease'}
      aria-label={increase ? 'Increase tempo' : 'Decrease tempo'}
      aria-disabled={disabled}
      title="Hold to repeat. Shift or Command adjusts by 10 BPM."
      onPointerDown={event => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const delta = step(event);
        adjust(delta);
        setHeld(delta);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={event => event.preventDefault()}
      onClick={event => {
        // Keyboard and assistive activation have no preceding pointer press.
        if (!disabled && event.detail === 0) adjust(step(event));
      }}
    >
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
        <path
          d={increase ? 'M3 12h18M12 3v18' : 'M3 12h18'}
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    </button>
  );
}

function TempoDial({ bpm, beatUnit, onChange, downbeat }: DialProps) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<((x: number, y: number) => number) | null>(null);
  // Focus follows a drag so arrow keys keep working, but only keyboard focus shows a ring.
  const [pointerFocus, setPointerFocus] = useState(false);

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.preventDefault();
    setPointerFocus(true);
    input.current?.focus({ preventScroll: true });
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const rect = target.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const { clientX, clientY } = event;

    // Scrub the readout in a straight line or turn the outer ring.
    if (Math.hypot(clientX - cx, clientY - cy) < rect.width * 0.3) {
      drag.current = (x, y) => bpm + x - clientX + clientY - y;
      return;
    }
    let previous: number | undefined = Math.atan2(clientY - cy, clientX - cx);
    let value = bpm;
    drag.current = (x, y) => {
      // Angle is unstable near the center. Resume on the other side without a jump.
      if (Math.hypot(x - cx, y - cy) < rect.width * 0.15) {
        previous = undefined;
        return value;
      }
      const current = Math.atan2(y - cy, x - cx);
      const delta = current - (previous ?? current);
      // Take the short arc across the atan2 discontinuity.
      const radians = Math.atan2(Math.sin(delta), Math.cos(delta));
      previous = current;
      value = clampTempo(value + (radians * 180) / Math.PI / degreesPerBpm);
      return value;
    };
  }

  return (
    <div
      className={pointerFocus ? 'dial pointer-focus' : 'dial'}
      onPointerDown={startDrag}
      onLostPointerCapture={event => {
        if (event.isPrimary) drag.current = null;
      }}
      onPointerMove={event => {
        if (
          !event.isPrimary ||
          !drag.current ||
          !event.currentTarget.hasPointerCapture(event.pointerId)
        ) {
          return;
        }
        onChange(
          clampTempo(Math.round(drag.current(event.clientX, event.clientY)))
        );
      }}
    >
      {scale}
      <div className="knob" aria-hidden="true">
        <i style={{ transform: `rotate(${angleFor(bpm)}deg)` }} />
        {downbeat !== undefined && <span key={downbeat} className="downbeat" />}
        <strong>{bpm}</strong>
        <span>BPM</span>
        {beatUnit !== 'quarter' && (
          <span className="beat-unit">{beatUnit.replace('-', ' ')}</span>
        )}
      </div>
      <input
        ref={input}
        aria-label="Tempo in beats per minute"
        type="range"
        min={minTempo}
        max={maxTempo}
        value={bpm}
        aria-valuetext={`${bpm} BPM, ${beatUnit.replace('-', ' ')} notes`}
        onChange={event => onChange(event.target.valueAsNumber)}
        onBlur={() => setPointerFocus(false)}
      />
    </div>
  );
}
