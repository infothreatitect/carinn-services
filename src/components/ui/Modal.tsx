import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  nested?: boolean;
  darkHeader?: boolean;
  headerContent?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-6xl',
};

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  nested = false,
  darkHeader = false,
  headerContent,
  footer,
  children,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Dialog'}
          className={`fixed inset-0 ${
            nested ? 'z-[90]' : 'z-[80]'
          } bg-[#211A14]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5`}
          onClick={onClose}
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${SIZE_CLASSES[size]} max-h-[90vh] flex flex-col rounded-2xl sm:rounded-3xl bg-white border border-[#E2D6C3] shadow-2xl overflow-hidden`}
          >
            {/* Fixed Header */}
            <div
              className={`shrink-0 px-5 sm:px-6 py-4 flex items-center justify-between gap-4 border-b ${
                darkHeader
                  ? 'bg-[#211A14] text-white border-white/10'
                  : 'bg-[#FAF6F0] text-[#211A14] border-[#E2D6C3]'
              }`}
            >
              {headerContent ? (
                <div className="min-w-0 flex-1">{headerContent}</div>
              ) : (
                <div className="min-w-0 flex-1">
                  {title && (
                    <h3 className="font-display font-bold text-lg sm:text-xl truncate">
                      {title}
                    </h3>
                  )}
                  {subtitle && (
                    <p
                      className={`text-xs mt-0.5 truncate ${
                        darkHeader ? 'text-white/70' : 'text-slate-500'
                      }`}
                    >
                      {subtitle}
                    </p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  darkHeader
                    ? 'bg-white/10 hover:bg-white/20 text-white'
                    : 'bg-slate-200/70 hover:bg-slate-300 text-slate-700'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
              {children}
            </div>

            {/* Optional Fixed Footer */}
            {footer && (
              <div className="shrink-0 px-5 sm:px-6 py-3.5 bg-[#FAF6F0] border-t border-[#E2D6C3] flex flex-wrap items-center justify-end gap-3">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
