import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  readonly open: boolean;
  readonly className: string;
  readonly labelledBy: string;
  readonly onClose: () => void;
  /** Une saisie en cours ne se ferme pas par Échap ou le retour arrière. */
  readonly dismissible?: boolean;
  readonly children: ReactNode;
}

/** Enveloppe les dialogues natifs : ouverture modale, Échap et focus initial. */
export function Modal({
  open,
  className,
  labelledBy,
  onClose,
  dismissible = true,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);

  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  }, [dismissible, onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
      const target =
        dialog.querySelector<HTMLElement>("[data-autofocus]") ??
        dialog.querySelector<HTMLElement>("button, [href], input, select, textarea");
      target?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      if (dismissibleRef.current) onCloseRef.current();
    };
    dialog.addEventListener("cancel", handleCancel);
    return () => dialog.removeEventListener("cancel", handleCancel);
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={className}
      aria-labelledby={labelledBy}
      aria-hidden={open ? undefined : true}
    >
      {open ? children : null}
    </dialog>
  );
}
