import { useEffect, useRef, type ReactNode, type RefObject } from "react";

interface DrawerProps {
  readonly open: boolean;
  readonly className: string;
  readonly labelledBy: string;
  /** Identifie le contenu ouvert : un changement recharge le focus et le défilement. */
  readonly focusKey: string | null;
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
}

function hasOtherOpenDialog(dialog: HTMLDialogElement): boolean {
  return Array.from(document.querySelectorAll("dialog[open]")).some(
    (candidate) => candidate !== dialog,
  );
}

/**
 * Panneau latéral non modal : la page derrière reste utilisable.
 * Un clic en dehors ou Échap le referme. Un déclencheur marqué
 * `data-drawer-trigger` laisse son action se dérouler sans fermer le panneau,
 * ce qui permet de basculer directement d'un contenu à un autre.
 */
export function Drawer({
  open,
  className,
  labelledBy,
  focusKey,
  onClose,
  returnFocusRef,
  children,
}: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const skipFocusRestore = useRef(false);
  const wasOpen = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.show();
      dialog.scrollTop = 0;
      const target =
        dialog.querySelector<HTMLElement>("[data-autofocus]") ??
        dialog.querySelector<HTMLElement>("button, [href], input, select, textarea");
      target?.focus();
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    if (dialog.open) dialog.close();
    wasOpen.current = false;
    if (!skipFocusRestore.current) {
      const target = returnFocusRef?.current;
      if (target?.isConnected) target.focus();
    }
    skipFocusRestore.current = false;
  }, [open, focusKey, returnFocusRef]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (dialog.contains(target)) return;
      if (target instanceof Element) {
        const otherDialog = target.closest("dialog[open]");
        if (otherDialog !== null && otherDialog !== dialog) return;
        if (target.closest("[data-drawer-trigger]") !== null) return;
      }
      skipFocusRestore.current = true;
      onCloseRef.current();
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const dialog = dialogRef.current;
      if (!dialog || hasOtherOpenDialog(dialog)) return;
      event.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      if (hasOtherOpenDialog(dialog)) return;
      onCloseRef.current();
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
