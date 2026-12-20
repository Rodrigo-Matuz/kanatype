import { FolderOpen, HardDriveDownload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAutoBackup } from "@/hooks/storage/useAutoBackup";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { BackupOutcome } from "@/lib/storage/autoBackup";
import { newestBackupAt } from "@/lib/storage/autoBackup";

type Props = {
	/** Shows a short message (the page's toast). */
	onMessage: (text: string) => void;
};

/**
 * The "Automatic backup" section of Privacy and data (desktop app only): what it does and what it
 * costs in privacy, the chosen folder with its latest backup, and the buttons to choose or change
 * the folder, back up now and stop. The page decides where it goes; this renders its own block.
 */
export default function AutoBackupBlock({ onMessage }: Props) {
	const { t, language } = useLanguage();
	const { state, choose, backUpNow, stop } = useAutoBackup();
	if (state.kind === "unsupported") return null;

	const when = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(
			new Date(at),
		);
	const say = (outcome: BackupOutcome | "cancelled", chosen: boolean) => {
		if (outcome === "cancelled") return;
		if (outcome.status === "problem")
			onMessage(t(`data.autobackup.problem.${outcome.problem}`));
		else if (outcome.status === "saved") onMessage(t("data.autobackup.saved"));
		else if (outcome.status === "nothing") onMessage(t("data.autobackup.nothing"));
		else if (chosen) onMessage(t("data.autobackup.chosen"));
		else onMessage(t("data.autobackup.current"));
	};

	const latest =
		state.kind === "on" ? newestBackupAt(state.backups.map((file) => file.name)) : null;

	return (
		<section className="data-block">
			<h2>{t("data.autobackup.title")}</h2>
			<div className="data-body">
				<p>{t("data.autobackup.description")}</p>
				<p>{t("data.autobackup.privacy")}</p>
				{state.kind === "on" && (
					<>
						<dl className="data-counts">
							<div>
								<dt>{t("data.autobackup.folder")}</dt>
								<dd className="data-path">{state.folder}</dd>
							</div>
							<div>
								<dt>{t("data.autobackup.last")}</dt>
								<dd>
									{latest === null ? t("data.autobackup.none") : when(latest)}
								</dd>
							</div>
						</dl>
						<p>{t("data.autobackup.count", { count: state.backups.length })}</p>
						{state.problem && (
							<p role="alert">{t(`data.autobackup.problem.${state.problem}`)}</p>
						)}
						<p>{t("data.autobackup.restore")}</p>
					</>
				)}
				<div className="data-actions">
					{state.kind === "on" ? (
						<>
							<Button
								type="button"
								variant="outline"
								onClick={() =>
									void backUpNow().then((outcome) => say(outcome, false))
								}
							>
								<HardDriveDownload aria-hidden="true" size={16} />
								{t("data.autobackup.now")}
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={() =>
									void choose(t("data.autobackup.picker")).then((outcome) =>
										say(outcome, true),
									)
								}
							>
								<FolderOpen aria-hidden="true" size={16} />
								{t("data.autobackup.change")}
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={() =>
									void stop().then(() => onMessage(t("data.autobackup.stopped")))
								}
							>
								<X aria-hidden="true" size={16} />
								{t("data.autobackup.stop")}
							</Button>
						</>
					) : (
						state.kind === "off" && (
							<Button
								type="button"
								variant="outline"
								onClick={() =>
									void choose(t("data.autobackup.picker")).then((outcome) =>
										say(outcome, true),
									)
								}
							>
								<FolderOpen aria-hidden="true" size={16} />
								{t("data.autobackup.choose")}
							</Button>
						)
					)}
				</div>
			</div>
		</section>
	);
}
