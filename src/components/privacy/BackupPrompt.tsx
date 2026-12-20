import { useEffect, useRef, useState } from "react";
import Dialog from "@/components/dialog/Dialog";
import RestoreBackupDialog from "@/components/privacy/RestoreBackupDialog";
import { Button } from "@/components/ui/button";
import { Toast, useToast } from "@/components/ui/toast";
import { type ChosenBackup, useRestore } from "@/hooks/storage/useRestore";
import { useLanguage } from "@/i18n/LanguageProvider";
import { backupPrompt, readPreference, writePreference } from "@/lib/core/preferences";
import { capabilities } from "@/lib/platform/platform";
import {
	type BackupProblem,
	backupFolder,
	CHECK_EVERY_MS,
	chooseBackupFolder,
	FIRST_CHECK_MS,
	hasStoredData,
} from "@/lib/storage/autoBackup";
import { ignoreForever, remindLater, shouldAsk } from "@/lib/storage/backupPrompt";

/**
 * Asks once the learner has something to lose, in the desktop or Android app, whether to save backups to a
 * folder: Enable (choose the folder; if it already holds backups and nothing is stored here yet,
 * offers to restore the newest), Remind me later (after 3 days, then every week) or Ignore (never
 * again). Escape, the corner button and a click outside all mean "Remind me later". It never shows
 * once a folder is chosen, and checks shortly after launch and then every few hours.
 */
export default function BackupPrompt({
	first = FIRST_CHECK_MS,
	every = CHECK_EVERY_MS,
}: {
	/** Milliseconds after mounting until the first check (tests shorten it). */
	first?: number;
	/** Milliseconds between later checks. */
	every?: number;
}) {
	const { t } = useLanguage();
	const { fromFolder, restore } = useRestore();
	const { toast, show } = useToast(2600);
	const [stage, setStage] = useState<"hidden" | "ask">("hidden");
	const [problem, setProblem] = useState<BackupProblem | null>(null);
	const [offer, setOffer] = useState<Extract<ChosenBackup, { status: "ready" }> | null>(null);
	const open = useRef(false);
	open.current = stage !== "hidden" || offer !== null;

	useEffect(() => {
		if (!capabilities().autoBackup) return;
		let alive = true;
		const check = async () => {
			if (open.current) return;
			try {
				const folderChosen = (await backupFolder().folder()) !== null;
				const record = readPreference(backupPrompt);
				// Cheap exits first: reading the database is only needed when a question may be due.
				if (folderChosen || record?.answer === "ignored") return;
				const hasData = await hasStoredData();
				if (
					alive &&
					!open.current &&
					shouldAsk({ record, now: Date.now(), hasData, folderChosen })
				) {
					setProblem(null);
					setStage("ask");
				}
			} catch {
				// No question is better than a broken start.
			}
		};
		const soon = setTimeout(() => void check(), first);
		const repeat = setInterval(() => void check(), every);
		return () => {
			alive = false;
			clearTimeout(soon);
			clearInterval(repeat);
		};
	}, [first, every]);

	const later = () => {
		writePreference(backupPrompt, remindLater(readPreference(backupPrompt), Date.now()));
		setStage("hidden");
	};
	const ignore = () => {
		writePreference(backupPrompt, ignoreForever(readPreference(backupPrompt)));
		setStage("hidden");
	};
	const enable = async () => {
		setProblem(null);
		const result = await chooseBackupFolder(t("data.autobackup.picker"));
		if (result.status === "cancelled") return;
		if (result.status === "done" && result.outcome.status === "problem") {
			setProblem(result.outcome.problem);
			return;
		}
		// A folder is chosen: the question is answered for good.
		writePreference(backupPrompt, null);
		setStage("hidden");
		if (result.status === "restore-offer") {
			const chosen = await fromFolder(result.name);
			if (chosen.status === "ready") setOffer(chosen);
			else if (chosen.status === "refused")
				show(t(`data.restore.refused.${chosen.problem}`), "error");
			return;
		}
		show(t("data.autobackup.chosen"));
	};

	return (
		<>
			{stage === "ask" && (
				<Dialog
					title={t("backup.prompt.title")}
					onClose={later}
					closeLabel={t("backup.prompt.later")}
				>
					<div className="dialog-body">
						<p>{t("backup.prompt.why")}</p>
						<p>{t("backup.prompt.how")}</p>
						{capabilities().plusPreview && <p>{t("backup.prompt.plus")}</p>}
						<p>{t("backup.prompt.anytime")}</p>
						{problem && <p role="alert">{t(`data.autobackup.problem.${problem}`)}</p>}
					</div>
					<div className="dialog-actions">
						<Button type="button" onClick={() => void enable()}>
							{t("backup.prompt.enable")}
						</Button>
						<Button type="button" variant="outline" onClick={later}>
							{t("backup.prompt.later")}
						</Button>
						<Button type="button" variant="outline" onClick={ignore}>
							{t("backup.prompt.ignore")}
						</Button>
					</div>
				</Dialog>
			)}
			{offer && (
				<RestoreBackupDialog
					summary={offer.summary}
					onCancel={() => setOffer(null)}
					onConfirm={() => {
						const { data } = offer;
						setOffer(null);
						void restore(data).then((result) =>
							show(
								t(result === "done" ? "data.restore.done" : "data.restore.failed"),
								result === "done" ? "success" : "error",
							),
						);
					}}
				/>
			)}
			<Toast toast={toast} />
		</>
	);
}
