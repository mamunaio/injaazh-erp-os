'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Info, Check, Loader2 } from 'lucide-react';
import { useScrollLock } from '@/lib/useScrollLock';

export interface ConfirmOptions {
  title?: string;
  message: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  variant?: 'danger' | 'info' | 'primary';
  allowCancel?: boolean;
  initialFocus?: 'cancel' | 'confirm';
  onConfirm?: () => Promise<void> | void;
}

export interface ConfirmDialogContextType {
  confirm: (options: ConfirmOptions | string) => Promise<boolean>;
}

const ConfirmDialogContext = createContext<ConfirmDialogContextType | undefined>(undefined);

export const useConfirm = () => {
  const context = useContext(ConfirmDialogContext);
  if (!context) {
    throw new Error('useConfirm must be used within a ConfirmDialogProvider');
  }
  return context;
};

export const ConfirmDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  useScrollLock(isOpen);
  const [options, setOptions] = useState<ConfirmOptions>({ message: '' });
  const [isProcessing, setIsProcessing] = useState(false);

  const resolveCallbackRef = useRef<((value: boolean) => void) | null>(null);
  const isResolvedRef = useRef(false);
  const triggerElementRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  const closeAndResolve = useCallback((result: boolean) => {
    if (isResolvedRef.current) return;
    isResolvedRef.current = true;

    setIsOpen(false);
    setIsProcessing(false);

    const resolve = resolveCallbackRef.current;
    resolveCallbackRef.current = null;
    if (resolve) {
      resolve(result);
    }

    // Restore focus to original triggering element
    if (triggerElementRef.current && typeof document !== 'undefined') {
      const el = triggerElementRef.current;
      triggerElementRef.current = null;
      setTimeout(() => {
        if (document.body.contains(el)) {
          try {
            el.focus();
          } catch {
            // Ignore if element is not focusable or detached
          }
        }
      }, 16);
    }
  }, []);

  const confirm = useCallback((opts: ConfirmOptions | string) => {
    // Capture the trigger element before opening
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      triggerElementRef.current = document.activeElement;
    } else {
      triggerElementRef.current = null;
    }

    // If an earlier confirmation is still pending, safely resolve it as false (cancelled)
    if (resolveCallbackRef.current && !isResolvedRef.current) {
      resolveCallbackRef.current(false);
    }

    const normalizedOptions: ConfirmOptions = typeof opts === 'string' ? { message: opts } : opts;
    setOptions(normalizedOptions);
    setIsProcessing(false);
    isResolvedRef.current = false;
    setIsOpen(true);

    return new Promise<boolean>((resolve) => {
      resolveCallbackRef.current = resolve;
    });
  }, []);

  const handleConfirm = async () => {
    if (isProcessing || isResolvedRef.current) return;

    if (options.onConfirm) {
      setIsProcessing(true);
      try {
        await options.onConfirm();
        closeAndResolve(true);
      } catch (err) {
        // Leave dialog open and interactive on async failure so user can recover
        setIsProcessing(false);
        throw err;
      }
    } else {
      closeAndResolve(true);
    }
  };

  const handleCancel = useCallback(() => {
    if (isProcessing || isResolvedRef.current) return;
    if (options.allowCancel === false) return;
    closeAndResolve(false);
  }, [isProcessing, options.allowCancel, closeAndResolve]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    e.preventDefault();
    handleCancel();
  };

  // Keyboard navigation: Escape key & Tab focus trapping
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Escape key cancellation
      if (e.key === 'Escape') {
        if (options.allowCancel !== false && !isProcessing) {
          e.preventDefault();
          e.stopPropagation();
          handleCancel();
        }
        return;
      }

      // 2. Focus Trap on Tab / Shift+Tab
      if (e.key === 'Tab' && dialogRef.current) {
        const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );

        if (focusableElements.length === 0) {
          e.preventDefault();
          return;
        }

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, options.allowCancel, isProcessing, handleCancel]);

  // Initial focus management
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (options.initialFocus === 'confirm' && confirmButtonRef.current) {
        confirmButtonRef.current.focus();
      } else if (cancelButtonRef.current) {
        cancelButtonRef.current.focus();
      } else if (confirmButtonRef.current) {
        confirmButtonRef.current.focus();
      } else if (dialogRef.current) {
        dialogRef.current.focus();
      }
    }, 30);

    return () => clearTimeout(timer);
  }, [isOpen, options.initialFocus]);

  const isDanger = Boolean(options.danger || options.variant === 'danger');

  return (
    <ConfirmDialogContext.Provider value={{ confirm }}>
      {children}
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 overscroll-contain overflow-y-auto"
          >
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={handleBackdropClick}
              aria-hidden="true"
            />

            {/* Modal Dialog Card */}
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role={isDanger ? 'alertdialog' : 'dialog'}
              aria-modal="true"
              aria-labelledby="confirm-dialog-title"
              aria-describedby="confirm-dialog-description"
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 my-auto flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col gap-5 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-5 shadow-2xl focus:outline-none sm:p-6"
            >
              <div className="flex gap-4 items-start">
                <div
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${isDanger ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-brand/10 text-brand-ink'}`}
                  aria-hidden="true"
                >
                  {isDanger ? (
                    <AlertTriangle size={20} />
                  ) : (
                    <Info size={20} />
                  )}
                </div>
                <div className="flex-1 pt-0.5">
                  <h3
                    id="confirm-dialog-title"
                    className="mb-1 text-base font-extrabold leading-snug text-primary"
                  >
                    {options.title || (isDanger ? 'Confirm Deletion' : 'Confirm Action')}
                  </h3>
                  <p
                    id="confirm-dialog-description"
                    className="text-xs leading-relaxed text-secondary"
                  >
                    {options.description || options.message}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 max-sm:[&>*]:flex-1">
                <button
                  ref={cancelButtonRef}
                  type="button"
                  onClick={handleCancel}
                  disabled={isProcessing}
                  className="btn btn-quiet focus:outline-none focus:ring-2 focus:ring-brand-ink"
                >
                  {options.cancelText || 'Cancel'}
                </button>
                <button
                  ref={confirmButtonRef}
                  type="button"
                  onClick={handleConfirm}
                  disabled={isProcessing}
                  aria-busy={isProcessing ? 'true' : undefined}
                  className={`btn focus:outline-none focus:ring-2 focus:ring-brand-ink focus:ring-offset-2 focus:ring-offset-surface ${isDanger ? 'btn-danger' : 'btn-primary'}`}
                >
                  {isProcessing ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Check size={18} />
                  )}
                  {options.confirmText || (isDanger ? 'Delete' : 'Confirm')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ConfirmDialogContext.Provider>
  );
};
