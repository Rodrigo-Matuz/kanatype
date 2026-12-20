import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { useKeyboardArea } from "@/hooks/ui/useKeyboardArea";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useModalShield } from "@/lib/core/shortcuts";
import { touchFirst } from "@/lib/platform/platform";

type Props = {
	title: string;
	onClose: () => void;
	children: ReactNode;
	/** Extra class for the window itself, for a page that needs another width. */
	className?: string;
	/**
	 * What the corner button is called. It is there on every window and shown only where there is no
	 * Escape key at hand (a phone); a window whose Escape means "no" says so, so the button does too.
	 */
	closeLabel?: string;
};

const FOCUSABLE =
	"input:not([type=file]), textarea, select, button:not(:disabled), summary, [href]";

/**
 * A window in front of the page for one job (changing a card, adding many at once). Escape or a
 * click outside closes it; Tab stays inside until it closes, and focus then goes back to the
 * button that opened it.
 */
export default function Dialog({ title, onClose, children, className, closeLabel }: Props) {
	const { t } = useLanguage();
	useModalShield();
	const titleId = useId();
	const dialog = useRef<HTMLDivElement>(null);
	// With the phone keyboard up, the window fits what is left above it, so a field being typed in
	// is not under the keyboard.
	const keyboard = useKeyboardArea(touchFirst());

	useEffect(() => {
		const opener = document.activeElement as HTMLElement | null;
		const first = dialog.current?.querySelector<HTMLElement>(
			"input:not([type=file]), textarea, select",
		);
		// Not the corner button: on a phone it comes first in the page, and the focus belongs to the
		// field or the main action.
		(first ?? dialog.current?.querySelector<HTMLElement>("button:not(.dialog-close)"))?.focus();
		return () => {
			if (opener?.isConnected) opener.focus();
		};
	}, []);

	return (
		<div
			className="dialog-backdrop"
			data-keyboard={keyboard ? "" : undefined}
			style={
				keyboard
					? ({
							"--vv-top": `${keyboard.top}px`,
							"--vv-h": `${keyboard.height}px`,
						} as React.CSSProperties)
					: undefined
			}
			onPointerDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div
				ref={dialog}
				className={
					className
						? `dialog-card dialog-wide dialog-x ${className}`
						: "dialog-card dialog-wide dialog-x"
				}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						onClose();
						return;
					}
					if (event.key !== "Tab") return;
					const items = [
						...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
					].filter(
						(item) => item.offsetParent !== null || item === document.activeElement,
					);
					const first = items[0];
					const last = items[items.length - 1];
					if (!first || !last) return;
					if (event.shiftKey && document.activeElement === first) {
						event.preventDefault();
						last.focus();
					} else if (!event.shiftKey && document.activeElement === last) {
						event.preventDefault();
						first.focus();
					}
				}}
			>
				<button
					type="button"
					className="dialog-close"
					aria-label={closeLabel ?? t("dialog.close")}
					title={closeLabel ?? t("dialog.close")}
					onClick={onClose}
				>
					<X aria-hidden="true" size={22} />
				</button>
				<h2 id={titleId}>{title}</h2>
				{children}
			</div>
		</div>
	);
}
