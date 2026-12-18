// A modal or right-hand drawer on the native <dialog> element: focus trap, inert page behind it and Escape
// come from the browser, so no extra script or inline style is needed (works under the strict CSP).
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  kind?: 'modal' | 'drawer' | 'menu';
  wide?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  /** CSS selector inside the dialog that should receive focus first */
  initialFocus?: string;
}

export function Modal({
  open,
  onClose,
  title,
  kind = 'modal',
  wide,
  footer,
  children,
  initialFocus,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const returnTo =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      const target = initialFocus ? dialog.querySelector<HTMLElement>(initialFocus) : null;
      target?.focus();
      return () => {
        if (dialog.open) dialog.close();
        returnTo?.focus?.();
      };
    }
    return undefined;
  }, [open, initialFocus]);

  if (!open) return <dialog ref={ref} className="modal" aria-labelledby={titleId} />;

  return (
    // The backdrop click is a mouse convenience only: keyboard users close the dialog with Escape or the Close button.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className={`modal modal--${kind}${wide ? ' modal--wide' : ''}`}
      aria-labelledby={titleId}
      onClose={() => onCloseRef.current()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current(); // a click on the backdrop
      }}
    >
      <div className="modal__panel">
        <header className="modal__head">
          <h2 id={titleId} className="display modal__title">
            {title}
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => onCloseRef.current()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__foot">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
