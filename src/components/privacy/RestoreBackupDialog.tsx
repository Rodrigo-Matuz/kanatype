import { ArchiveRestore, ShieldCheck } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useModalShield } from "@/lib/core/shortcuts";
import type { BackupSummary } from "@/lib/storage/restore";

type Props = {
	summary: BackupSummary;
	onCancel: () => void;
	onConfirm: () => void;
};

/** Says what a backup holds and what restoring it replaces, before anything is replaced. */
export default function RestoreBackupDialog({ summary, onCancel, onConfirm }: Props) {
	useModalShield();
	const { t, language } = useLanguage();
	const titleId = useId();
	const bodyId = useId();
	const cancel = useRef<HTMLButtonElement>(null);
	const confirm = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		cancel.current?.focus();
	}, []);

	const date = new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
		new Date(summary.exportedAt),
	);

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
				<h2 id={titleId}>{t("data.restore.dialog.title")}</h2>
				<div id={bodyId} className="dialog-body">
					<p>
						{t("data.restore.dialog.made", {
							date,
							texts: summary.texts,
							cards: summary.cards,
							sessions: summary.sessions,
						})}
					</p>
					{summary.unreadable.length > 0 && (
						<p>
							{t("data.restore.dialog.incomplete", {
								parts: summary.unreadable.join(", "),
							})}
						</p>
					)}
					<p>{t("data.restore.dialog.replaces")}</p>
					<p className="dialog-note">
						<ShieldCheck aria-hidden="true" size={18} />
						<span>{t("data.restore.dialog.safety")}</span>
					</p>
				</div>
				<div className="dialog-actions">
					<Button ref={cancel} type="button" variant="outline" onClick={onCancel}>
						{t("data.restore.dialog.cancel")}
					</Button>
					<Button ref={confirm} type="button" variant="default" onClick={onConfirm}>
						<ArchiveRestore aria-hidden="true" size={16} />
						{t("data.restore.dialog.confirm")}
					</Button>
				</div>
			</div>
		</div>
	);
}
