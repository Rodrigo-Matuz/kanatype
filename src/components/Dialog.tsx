import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useModalShield } from "@/lib/shortcuts";

type Props = {
	title: string;
	onClose: () => void;
	children: ReactNode;
	/** Extra class for the window itself, for a page that needs another width. */
	className?: string;
	/** A close button in the corner, shown on a phone, where Escape is not at hand. */
	closeButton?: boolean;
};

const FOCUSABLE =
	"input:not([type=file]), textarea, select, button:not(:disabled), summary, [href]";

/**
 * A window in front of the page for one job (changing a card, adding many at once). Escape or a
 * click outside closes it; Tab stays inside until it closes, and focus then goes back to the
 * button that opened it.
 */
export default function Dialog({ title, onClose, children, className, closeButton }: Props) {
	const { t } = useLanguage();
	useModalShield();
	const titleId = useId();
	const dialog = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const opener = document.activeElement as HTMLElement | null;
		const first = dialog.current?.querySelector<HTMLElement>(
			"input:not([type=file]), textarea, select",
		);
		(first ?? dialog.current?.querySelector<HTMLElement>("button"))?.focus();
		return () => {
			if (opener?.isConnected) opener.focus();
		};
	}, []);

	return (
		<div
			className="dialog-backdrop"
			onPointerDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div
				ref={dialog}
				className={
					className ? `dialog-card dialog-wide ${className}` : "dialog-card dialog-wide"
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
				{closeButton && (
					<button
						type="button"
						className="dialog-close"
						aria-label={t("dialog.close")}
						title={t("dialog.close")}
						onClick={onClose}
					>
						<X aria-hidden="true" size={22} />
					</button>
				)}
				<h2 id={titleId}>{title}</h2>
				{children}
			</div>
		</div>
	);
}
