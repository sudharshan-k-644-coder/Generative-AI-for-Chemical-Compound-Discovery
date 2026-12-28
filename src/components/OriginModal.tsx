import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';

interface OriginModalProps {
  open: boolean;
  anchorRect: DOMRect | null;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Origin-anchored modal that emerges directly from the trigger button's coordinates
 * and collapses back toward its source, rather than popping generically from center.
 */
export const OriginModal: React.FC<OriginModalProps> = ({
  open,
  anchorRect,
  onClose,
  title,
  subtitle,
  footer,
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Compute offset from viewport center to the trigger button
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const originDx = anchorRect ? anchorRect.left + anchorRect.width / 2 - vw / 2 : 0;
  const originDy = anchorRect ? anchorRect.top + anchorRect.height / 2 - vh / 2 : 0;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    x: originDx,
                    y: originDy,
                    scale: 0.25,
                  }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : {
                    opacity: 1,
                    x: 0,
                    y: 0,
                    scale: 1,
                  }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    x: originDx,
                    y: originDy,
                    scale: 0.25,
                  }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.15 }
                : { type: 'spring', bounce: 0, duration: 0.34 }
            }
            className="relative w-full max-w-xl max-h-[88vh] flex flex-col hf-card border hf-border rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 px-5 py-3.5 border-b hf-border flex items-center justify-between gap-4 apple-chrome">
              <div className="min-w-0">
                {subtitle && <div className="text-[11px] font-mono hf-text-muted">{subtitle}</div>}
                <h3 className="text-base font-semibold hf-text truncate">{title}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium hf-text-secondary hf-surface-3 hover:opacity-85 rounded-lg"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0">{children}</div>
            {footer && (
              <div className="shrink-0 px-5 py-3.5 border-t hf-border hf-card">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
