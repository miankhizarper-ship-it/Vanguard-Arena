import React, {useEffect, useRef, useState} from 'react';

export interface TouchState {
  stickX: number; // raw -1..1 (shape in loop)
  stickY: number;
  stickActive: boolean;
  lookDeltaX: number; // accumulated touch look deltas consumed by Game loop
  lookDeltaY: number;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

// Primary pointer only: never add maxTouchPoints, 'ontouchstart', or width checks.
const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (
  usingTouch = isCoarsePointer(),
): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  lookDeltaX: 0,
  lookDeltaY: 0,
  held: {},
  taps: {},
  usingTouch,
});

export function shapeAxis(raw: number, deadZone = 0.15, expo = 1.6): number {
  const a = Math.abs(raw);
  if (a <= deadZone) return 0;
  return (
    Math.sign(raw) * Math.pow(Math.min(1, (a - deadZone) / (1 - deadZone)), expo)
  );
}

export function shapeStick(
  x: number,
  y: number,
  deadZone = 0.15,
  expo = 1.6,
): {x: number; y: number} {
  const r = Math.hypot(x, y);
  if (r <= deadZone) return {x: 0, y: 0};
  const k = Math.pow(Math.min(1, (r - deadZone) / (1 - deadZone)), expo) / r;
  return {x: x * k, y: y * k};
}

export function approach(
  current: number,
  target: number,
  rate: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

// Follows latest input: shown on coarse pointers & touch/pen; hidden on mouse click & non-input keydown.
export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);

  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };

    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        lookDeltaX: 0,
        lookDeltaY: 0,
        held: {},
        taps: {},
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };

    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);

  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);

  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);

  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

const showPressed = (el: HTMLElement, pressed: boolean) => {
  el.style.opacity = pressed ? '0.9' : '';
};

export function FloatingStick({
  touch,
  radius = 58,
  axis = 'xy',
  className = '',
  style,
}: {
  touch: React.MutableRefObject<TouchState>;
  radius?: number;
  axis?: 'xy' | 'x';
  className?: string;
  style?: React.CSSProperties;
}) {
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const centerStick = () => {
    Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  useEffect(
    () => () => {
      Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    },
    [touch],
  );

  const release = (e: React.PointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    centerStick();
    if (baseRef.current) {
      Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
    }
  };

  return (
    <div
      data-testid="mobile-joystick"
      aria-label="Movement Joystick"
      className={`absolute touch-none select-none pointer-events-auto ${className}`}
      style={{
        WebkitTouchCallout: 'none',
        touchAction: 'none',
        overscrollBehavior: 'none',
        ...style,
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        origin.current = {x: e.clientX, y: e.clientY};
        const rect = e.currentTarget.getBoundingClientRect();
        const half = 56;
        if (baseRef.current) {
          const cx = Math.max(
            half,
            Math.min(Math.max(half, rect.width - half), e.clientX - rect.left),
          );
          const cy = Math.max(
            half,
            Math.min(Math.max(half, rect.height - half), e.clientY - rect.top),
          );
          baseRef.current.style.left = `${cx}px`;
          baseRef.current.style.top = `${cy}px`;
        }
        centerStick();
        touch.current.stickActive = true;
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        e.preventDefault();
        const dx = e.clientX - origin.current.x;
        const dy = axis === 'x' ? 0 : e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy);
        const k = len > radius ? radius / len : 1;
        touch.current.stickX = (dx * k) / radius;
        touch.current.stickY = (dy * k) / radius;
        if (knobRef.current) {
          knobRef.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      <div
        ref={baseRef}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-cyan-300/70 bg-slate-950/45 opacity-65 shadow-lg"
        style={{left: '50%', top: '50%'}}>
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 w-12 h-12 rounded-full bg-cyan-300/85 border border-white/80 shadow"
        />
      </div>
    </div>
  );
}

export function HoldButton({
  touch,
  name,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const pointerId = useRef<number | null>(null);
  useEffect(
    () => () => {
      touch.current.held[name] = false;
    },
    [touch, name],
  );
  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    touch.current.held[name] = false;
    showPressed(e.currentTarget, false);
  };
  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto opacity-65 ${className}`}
      style={{
        WebkitTouchCallout: 'none',
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.held[name] = true;
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      {children}
    </button>
  );
}

export function TapButton({
  touch,
  name,
  holdToo = false,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  holdToo?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const pointerId = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (holdToo) touch.current.held[name] = false;
    },
    [touch, name, holdToo],
  );
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerId.current !== null && e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    if (holdToo) touch.current.held[name] = false;
    showPressed(e.currentTarget, false);
  };
  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto opacity-65 ${className}`}
      style={{
        WebkitTouchCallout: 'none',
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        if (holdToo) touch.current.held[name] = true;
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

/**
 * Right-half touch aim surface + Left-thumb FloatingStick + <=3 right-thumb buttons.
 * Ensures horizontal dragging while scoped never triggers browser back/forward gestures.
 */
export function ShooterTouchControls({
  touch,
  ammoLabel,
  scoped,
  holdToScope,
  stickRadius,
  buttonScale = 'standard',
  layoutPreset = 'standard',
}: {
  touch: React.MutableRefObject<TouchState>;
  ammoLabel: string;
  scoped: boolean;
  holdToScope: boolean;
  stickRadius: number;
  buttonScale?: 'compact' | 'standard' | 'large';
  layoutPreset?: 'standard' | 'elevated';
}) {
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({x: 0, y: 0});

  const endLook = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
  };

  const bottomOffset = layoutPreset === 'elevated' ? 52 : 28;
  const tapSizeClass =
    buttonScale === 'compact'
      ? 'w-12 h-12 sm:w-14 sm:h-14'
      : buttonScale === 'large'
        ? 'w-16 h-16 sm:w-18 sm:h-18'
        : 'w-14 h-14 sm:w-16 sm:h-16';
  const fireSizeClass =
    buttonScale === 'compact'
      ? 'w-14 h-14 sm:w-16 sm:h-16'
      : buttonScale === 'large'
        ? 'w-20 h-20 sm:w-22 sm:h-22'
        : 'w-16 h-16 sm:w-20 sm:h-20';

  return (
    <div
      className="absolute inset-0 z-30 pointer-events-none select-none"
      style={{touchAction: 'none', overscrollBehavior: 'none'}}
      onContextMenu={(e) => e.preventDefault()}>
      {/* Right-half touch aim drag surface (under right-thumb buttons) */}
      <div
        aria-label="Aim surface"
        className="absolute top-12 bottom-0 right-0 left-1/2 pointer-events-auto touch-none select-none"
        style={{
          WebkitTouchCallout: 'none',
          touchAction: 'none',
          overscrollBehavior: 'none',
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          e.preventDefault();
          e.stopPropagation();
          lookPointerId.current = e.pointerId;
          lastLookPos.current = {x: e.clientX, y: e.clientY};
          if (e.currentTarget.isConnected) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== lookPointerId.current) return;
          e.preventDefault();
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = {x: e.clientX, y: e.clientY};
          touch.current.lookDeltaX += dx;
          touch.current.lookDeltaY += dy;
        }}
        onPointerUp={endLook}
        onPointerCancel={endLook}
        onLostPointerCapture={endLook}
      />

      {/* Left-thumb FloatingStick (>=32px from left, stays 100% active while scoped) */}
      <FloatingStick
        touch={touch}
        radius={stickRadius}
        axis="xy"
        className="left-8 w-[calc(50%-40px)] max-w-[230px] h-[45%] max-h-[200px] min-h-[120px]"
        style={{
          bottom: `calc(${bottomOffset}px + env(safe-area-inset-bottom, 0px))`,
        }}
      />

      {/* Right-thumb cluster: strictly <=3 buttons and <=1 HoldButton */}
      <div
        className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
        style={{
          bottom: `calc(${bottomOffset}px + env(safe-area-inset-bottom, 0px))`,
        }}>
        <TapButton
          touch={touch}
          name="jump"
          className={`${tapSizeClass} min-w-[48px] min-h-[48px] rounded-full border-2 border-slate-200/80 bg-slate-900/75 text-white text-[11px] font-bold shrink-0 flex items-center justify-center shadow-lg`}>
          JUMP
        </TapButton>
        <TapButton
          touch={touch}
          name="scope"
          holdToo={holdToScope}
          className={`${tapSizeClass} min-w-[48px] min-h-[48px] rounded-full border-2 text-[11px] font-bold shrink-0 flex items-center justify-center shadow-lg ${
            scoped
              ? 'border-amber-300 bg-amber-500/85 text-slate-950'
              : 'border-cyan-300/80 bg-slate-900/75 text-cyan-100'
          }`}>
          {scoped ? 'ADS' : 'SCOPE'}
        </TapButton>
        <HoldButton
          touch={touch}
          name="fire"
          className={`${fireSizeClass} min-w-[48px] min-h-[48px] rounded-full border-2 border-amber-200 bg-amber-500/80 text-slate-950 font-black text-xs shrink-0 flex flex-col items-center justify-center leading-tight shadow-xl`}>
          <span>FIRE</span>
          <span className="text-[10px] font-mono opacity-90">{ammoLabel}</span>
        </HoldButton>
      </div>
    </div>
  );
}
