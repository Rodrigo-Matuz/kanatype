import { ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useModalShield } from "@/lib/core/shortcuts";

type Props = {
	/** Deleting a working history, or starting over from a damaged file. */
	variant?: "delete" | "reset";
	onCancel: () => void;
	onConfirm: () => void;
};

/** Names what deleting learning data removes and what it keeps, before anything is removed. */
export default function DeleteLearningDataDialog({
	variant = "delete",
	onCancel,
	onConfirm,
}: Props) {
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
					if (event.key === "Tab") {
						event.preventDefault();
						(document.activeElement === cancel.current
							? confirm
							: cancel
						).current?.focus();
					}
				}}
			>
				<h2 id={titleId}>{t(`data.${variant}.title`)}</h2>
				<div id={bodyId} className="dialog-body">
					<p>{t(`data.${variant}.what`)}</p>
					<p>{t(`data.${variant}.keeps`)}</p>
					<p className="dialog-note">
						<ShieldCheck aria-hidden="true" size={18} />
						<span>{t(`data.${variant}.effect`)}</span>
					</p>
				</div>
				<div className="dialog-actions">
					<Button ref={cancel} type="button" variant="outline" onClick={onCancel}>
						{t(`data.${variant}.cancel`)}
					</Button>
					<Button ref={confirm} type="button" variant="default" onClick={onConfirm}>
						<Trash2 aria-hidden="true" size={16} />
						{t(`data.${variant}.confirm`)}
					</Button>
				</div>
			</div>
		</div>
	);
}
