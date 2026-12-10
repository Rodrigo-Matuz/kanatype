import { RotateCcw, ShieldCheck } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useModalShield } from "@/lib/shortcuts";

type Props = {
	onCancel: () => void;
	onConfirm: () => void;
};

/**
 * Explains the hidden adaptive progress before erasing it: what is kept, that it never leaves
 * the device, and what a reset changes. A React modal rather than window.confirm(), which is
 * unreliable in mobile webviews and can't hold this much text.
 */
export default function ResetProgressDialog({ onCancel, onConfirm }: Props) {
	useModalShield();
	const { t } = useLanguage();
	const titleId = useId();
	const bodyId = useId();
	const cancel = useRef<HTMLButtonElement>(null);
	const confirm = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		cancel.current?.focus();
	}, []);

	return (
		<div
			className="dialog-backdrop"
			onPointerDown={(event) => {
				if (event.target === event.currentTarget) onCancel();
			}}
		>
			<div
				className="dialog-card"
				role="alertdialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-describedby={bodyId}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						onCancel();
					}
					// Keep Tab inside the two buttons.
					if (event.key === "Tab") {
						event.preventDefault();
						(document.activeElement === cancel.current
							? confirm
							: cancel
						).current?.focus();
					}
				}}
			>
				<h2 id={titleId}>{t("app.progress.title")}</h2>
				<div id={bodyId} className="dialog-body">
					<p>{t("app.progress.what")}</p>
					<p className="dialog-note">
						<ShieldCheck aria-hidden="true" size={18} />
						<span>{t("app.progress.privacy")}</span>
					</p>
					<p>{t("app.progress.effect")}</p>
				</div>
				<div className="dialog-actions">
					<Button ref={cancel} type="button" variant="outline" onClick={onCancel}>
						{t("app.progress.cancel")}
					</Button>
					<Button ref={confirm} type="button" variant="default" onClick={onConfirm}>
						<RotateCcw aria-hidden="true" size={16} />
						{t("app.progress.confirmButton")}
					</Button>
				</div>
			</div>
		</div>
	);
}
