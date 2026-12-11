import React, { useCallback, useEffect, useRef } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';

interface FluidSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

// Apple Designing Fluid Interfaces (WWDC 2018) momentum projection
function project(initialVelocityPxPerSec: number, decelerationRate = 0.998): number {
  return (initialVelocityPxPerSec / 1000) * (decelerationRate / (1 - decelerationRate));
}

// Progressive boundary resistance (rubber-banding)
function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const FluidSheet: React.FC<FluidSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const y = useMotionValue(typeof window !== 'undefined' ? window.innerHeight : 800);
  const backdropOpacity = useMotionValue(0);

  const animControlsRef = useRef<{ stop: () => void } | null>(null);
  const backdropAnimRef = useRef<{ stop: () => void } | null>(null);

  // Pointer drag state with position+timestamp history for velocity handoff
  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startSheetY: number;
    history: Array<{ y: number; t: number }>;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startSheetY: 0,
    history: [],
  });

  const [visible, setVisible] = React.useState(open);
  const scrimRef = useRef<HTMLDivElement | null>(null);

  const stopAnimations = useCallback(() => {
    animControlsRef.current?.stop();
    backdropAnimRef.current?.stop();
  }, []);

  const animateTo = useCallback(
    (targetY: number, targetOpacity: number, velocityY = 0, bounce = 0, onComplete?: () => void) => {
      stopAnimations();
      if (prefersReducedMotion) {
        y.set(targetY);
        backdropAnimRef.current = animate(backdropOpacity, targetOpacity, {
          duration: 0.16,
          ease: 'easeOut',
          onComplete,
        });
        return;
      }

      animControlsRef.current = animate(y, targetY, {
        type: 'spring',
        bounce,
        duration: 0.36,
        velocity: velocityY,
        onComplete,
      });
      backdropAnimRef.current = animate(backdropOpacity, targetOpacity, {
        type: 'spring',
        bounce: 0,
        duration: 0.32,
      });
    },
    [backdropOpacity, prefersReducedMotion, stopAnimations, y]
  );

  // Open / close effect — always animates from current live presentation value
  useEffect(() => {
    if (open) {
      setVisible(true);
      const closedY = Math.min(720, window.innerHeight * 0.9);
      if (y.get() > closedY || y.get() < 0) {
        y.set(closedY);
      }
      animateTo(0, 1, 0, 0);
    } else {
      const closedY = Math.min(760, window.innerHeight * 0.95);
      animateTo(closedY, 0, 0, 0, () => setVisible(false));
    }
  }, [open, animateTo, y]);

  // Escape key closes sheet (never trap the user)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow grabbing and reversing even mid-flight!
    if ((e.target as HTMLElement).closest('button')) return;
    stopAnimations();
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startSheetY: y.get(), // live on-screen presentation value
      history: [{ y: e.clientY, t: now }],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || dragState.current.pointerId !== e.pointerId) return;
    const delta = e.clientY - dragState.current.startY;
    const rawY = dragState.current.startSheetY + delta;
    const height = sheetRef.current?.getBoundingClientRect().height || 520;

    // 1:1 tracking downward; rubber-band upward past 0
    const nextY = rawY < 0 ? -rubberband(-rawY, height, 0.45) : rawY;
    y.set(nextY);

    const progress = Math.max(0, Math.min(1, 1 - nextY / height));
    backdropOpacity.set(progress);

    const now = performance.now();
    const hist = dragState.current.history;
    hist.push({ y: e.clientY, t: now });
    while (hist.length > 2 && now - hist[0].t > 120) {
      hist.shift();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active || dragState.current.pointerId !== e.pointerId) return;
    dragState.current.active = false;
    dragState.current.pointerId = null;

    const hist = dragState.current.history;
    let velocityY = 0; // px/s
    if (hist.length >= 2) {
      const first = hist[0];
      const last = hist[hist.length - 1];
      const dt = Math.max(8, last.t - first.t) / 1000;
      velocityY = (last.y - first.y) / dt;
    }

    const currentY = y.get();
    const height = sheetRef.current?.getBoundingClientRect().height || 520;
    const projectedY = currentY + project(velocityY, 0.996);

    const shouldClose = projectedY > height * 0.38 || (velocityY > 650 && currentY > 24);
    const hasFlickMomentum = Math.abs(velocityY) > 250;

    if (shouldClose) {
      const closedY = Math.min(760, window.innerHeight * 0.95);
      animateTo(closedY, 0, velocityY, 0, () => {
        setVisible(false);
        onClose();
      });
    } else {
      animateTo(0, 1, velocityY, hasFlickMomentum ? 0.14 : 0);
    }
  };

  if (!visible && !open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      {/* Translucent Dimming Scrim (1:1 synced with drag) */}
      <div
        ref={scrimRef}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
      />

      {/* Interruptible 1:1 Gesture-Tracked Sheet */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-4xl max-h-[88vh] flex flex-col rounded-t-2xl border hf-border shadow-2xl apple-chrome overflow-hidden"
      >
        <MotionSheetBinder
          yValue={y}
          opacityValue={backdropOpacity}
          sheetRef={sheetRef}
          scrimRef={scrimRef}
          open={visible}
        />

        {/* Grabbable Handle & Header with Explicit Close Button */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="cursor-grab active:cursor-grabbing select-none px-5 pt-2.5 pb-3.5 border-b hf-border hf-surface-2 flex flex-col gap-2.5"
        >
          <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 reading:bg-[#CBBBA2] rounded-full mx-auto" />
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              {subtitle && (
                <div className="text-[11px] font-mono hf-text-muted truncate">{subtitle}</div>
              )}
              <h3 className="text-base font-semibold hf-text truncate">{title}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hf-text-secondary hf-surface-3 hover:opacity-85 rounded-lg shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 hf-card flex-1">{children}</div>
      </div>
    </div>
  );
};

// Syncs MotionValues directly to DOM transforms/opacity at 60/120fps without React re-renders
const MotionSheetBinder: React.FC<{
  yValue: ReturnType<typeof useMotionValue<number>>;
  opacityValue: ReturnType<typeof useMotionValue<number>>;
  sheetRef: React.RefObject<HTMLDivElement | null>;
  scrimRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
}> = ({ yValue, opacityValue, sheetRef, scrimRef, open }) => {
  useEffect(() => {
    const el = sheetRef.current;
    const scrim = scrimRef.current;
    if (el && open) {
      el.style.display = 'flex';
      el.style.transform = `translate3d(0, ${yValue.get().toFixed(2)}px, 0)`;
    }
    if (scrim) {
      scrim.style.opacity = String(opacityValue.get());
    }
    const unsubY = yValue.on('change', (latest) => {
      if (sheetRef.current) {
        sheetRef.current.style.transform = `translate3d(0, ${latest.toFixed(2)}px, 0)`;
      }
    });
    const unsubOpacity = opacityValue.on('change', (latest) => {
      if (scrimRef.current) {
        scrimRef.current.style.opacity = String(latest);
      }
    });
    return () => {
      unsubY();
      unsubOpacity();
    };
  }, [yValue, opacityValue, sheetRef, scrimRef, open]);
  return null;
};
