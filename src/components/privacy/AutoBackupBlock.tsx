import { ArchiveRestore, FolderOpen, HardDriveDownload, ShieldAlert, X } from "lucide-react";
import { useId, useState } from "react";
import BackupPermissionDialog from "@/components/privacy/BackupPermissionDialog";
import { Setting } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import RichText from "@/components/ui/rich-text";
import { useAutoBackup } from "@/hooks/storage/useAutoBackup";
import { useLanguage } from "@/i18n/LanguageProvider";
import { capabilities } from "@/lib/platform/platform";
import {
	type BackupOutcome,
	type ChooseResult,
	newestBackupAt,
	newestBackupName,
} from "@/lib/storage/autoBackup";

type Props = {
	/** Shows a short message (the page's toast). */
	onMessage: (text: string) => void;
	/** Opens the restore window for the backup `name` in the folder (the page owns that window). */
	onRestore: (name: string) => void;
};

/**
 * The "Automatic backup" row of Privacy and data (desktop and Android apps), a `Setting` for the
 * page's backup group: what it does and what it costs in privacy, the chosen folder with its latest
 * backup and how many copies there are, and the buttons to choose or change the folder, back up
 * now, restore the newest backup and stop. Renders nothing where the app cannot back up.
 */
export default function AutoBackupBlock({ onMessage, onRestore }: Props) {
	const { t, language } = useLanguage();
	const { state, choose, backUpNow, stop, recheck } = useAutoBackup();
	const id = useId();
	// The window that explains how to allow KanaType to write in a folder the system refused.
	const [permission, setPermission] = useState(false);
	if (state.kind === "unsupported") return null;

	const when = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(
			new Date(at),
		);
	const say = (outcome: BackupOutcome, chosen: boolean) => {
		if (
			outcome.status === "problem" &&
			outcome.problem === "not-writable" &&
			capabilities().desktopApp
		)
			setPermission(true);
		else if (outcome.status === "problem")
			onMessage(t(`data.autobackup.problem.${outcome.problem}`));
		else if (outcome.status === "saved") onMessage(t("data.autobackup.saved"));
		else if (outcome.status === "nothing") onMessage(t("data.autobackup.nothing"));
		else if (chosen) onMessage(t("data.autobackup.chosen"));
		else onMessage(t("data.autobackup.current"));
	};

	const picked = (result: ChooseResult) => {
		if (result.status === "restore-offer") onRestore(result.name);
		else if (result.status === "done") say(result.outcome, true);
		else if (result.status === "no-permission") {
			if (capabilities().desktopApp) setPermission(true);
			else onMessage(t("data.autobackup.problem.not-writable"));
		}
	};
	// The folder takes files now: carry on as if choosing it had worked, and say so.
	const fixed = (result: ChooseResult) => {
		setPermission(false);
		if (result.status === "restore-offer") onRestore(result.name);
		else if (result.status === "done" && result.outcome.status === "problem")
			onMessage(t(`data.autobackup.problem.${result.outcome.problem}`));
		else onMessage(t("backup.permission.done"));
	};

	const latest =
		state.kind === "on" ? newestBackupAt(state.backups.map((file) => file.name)) : null;

	const on = state.kind === "on";
	const pick = () => void choose(t("data.autobackup.picker")).then(picked);

	return (
		<Setting
			title={t("data.autobackup.title")}
			stacked={on}
			titleId={`${id}-title`}
			descriptionId={`${id}-text`}
			description={
				<>
					<RichText markdown={t("data.autobackup.description")} />
					<RichText markdown={t("data.autobackup.privacy")} />
					{state.kind === "on" && state.problem && (
						<p className="setting-problem" role="alert">
							{t(`data.autobackup.problem.${state.problem}`)}
						</p>
					)}
					{state.kind === "on" && <p>{t("data.autobackup.restore")}</p>}
				</>
			}
		>
			{state.kind === "on" && (
				<>
					<dl className="data-counts">
						<div>
							<dt>{t("data.autobackup.folder")}</dt>
							<dd className="data-path">{state.folder}</dd>
						</div>
						<div>
							<dt>{t("data.autobackup.last")}</dt>
							<dd className="data-when">
								{latest === null ? t("data.autobackup.none") : when(latest)}
							</dd>
						</div>
					</dl>
					<p className="data-count-line">
						{t("data.autobackup.count", { count: state.backups.length })}
					</p>
					<div className="data-actions">
						{state.problem === "not-writable" && capabilities().desktopApp && (
							<Button
								type="button"
								aria-haspopup="dialog"
								onClick={() => setPermission(true)}
							>
								<ShieldAlert aria-hidden="true" size={16} />
								{t("data.autobackup.fix")}
							</Button>
						)}
						<Button
							type="button"
							variant="outline"
							onClick={() => void backUpNow().then((outcome) => say(outcome, false))}
						>
							<HardDriveDownload aria-hidden="true" size={16} />
							{t("data.autobackup.now")}
						</Button>
						<Button
							type="button"
							variant="outline"
							aria-haspopup="dialog"
							disabled={state.backups.length === 0}
							onClick={() => {
								const name = newestBackupName(
									state.backups.map((file) => file.name),
								);
								if (name) onRestore(name);
							}}
						>
							<ArchiveRestore aria-hidden="true" size={16} />
							{t("data.autobackup.restoreNewest")}
						</Button>
						<Button type="button" variant="outline" onClick={pick}>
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
					</div>
				</>
			)}
			{state.kind === "off" && (
				<Button type="button" variant="outline" onClick={pick}>
					<FolderOpen aria-hidden="true" size={16} />
					{t("data.autobackup.choose")}
				</Button>
			)}
			{permission && (
				<BackupPermissionDialog
					folder={state.kind === "on" ? state.folder : null}
					recheck={recheck}
					onFixed={fixed}
					onChooseOther={() => {
						setPermission(false);
						pick();
					}}
					onClose={() => setPermission(false)}
				/>
			)}
		</Setting>
	);
}
