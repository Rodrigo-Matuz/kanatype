import { Check, Copy, FolderOpen, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import Dialog from "@/components/dialog/Dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/platform/clipboard";
import { onWindows } from "@/lib/platform/platform";
import {
	backupFolder,
	type ChooseResult,
	type RecheckResult,
	recheckBackupFolder,
} from "@/lib/storage/autoBackup";

/** The steps, as catalog keys (Windows has its own security settings; elsewhere it is a folder permission). */
const WINDOWS_STEPS = [
	"backup.permission.windowsStep1",
	"backup.permission.windowsStep2",
	"backup.permission.windowsStep3",
	"backup.permission.windowsStep4",
] as const;
const OTHER_STEPS = ["backup.permission.otherStep1", "backup.permission.otherStep2"] as const;

type Props = {
	/** The folder to name, when the page already knows it (a chosen folder that stopped taking files). */
	folder?: string | null;
	/** Tries again; defaults to `recheckBackupFolder`. A page passes its own so it can refresh itself. */
	recheck?: () => Promise<RecheckResult>;
	/** The folder takes files now; this is what choosing it led to. The window closes itself first. */
	onFixed: (result: ChooseResult) => void;
	/** The learner would rather pick another folder. */
	onChooseOther: () => void;
	/** Not now. */
	onClose: () => void;
};

/**
 * Shown when the system refuses KanaType a file in the folder the learner picked (on Windows,
 * Controlled folder access does this to Documents, Pictures and Desktop). It names the folder, says
 * how to allow KanaType, shows the program's path to pick in Windows Security, and has a Check again
 * button that tries the folder again: once it works the window closes and the page says so.
 */
export default function BackupPermissionDialog({
	folder,
	recheck = recheckBackupFolder,
	onFixed,
	onChooseOther,
	onClose,
}: Props) {
	const { t } = useLanguage();
	const windows = onWindows();
	const [shown, setShown] = useState<string | null>(folder ?? null);
	const [program, setProgram] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [blocked, setBlocked] = useState(false);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		let alive = true;
		void (async () => {
			try {
				const target = backupFolder();
				const [pending, chosen, exe] = await Promise.all([
					target.pending(),
					target.folder(),
					target.program(),
				]);
				if (!alive) return;
				setShown((current) => current ?? pending ?? chosen);
				setProgram(exe);
			} catch {
				// The window still explains what to do without the paths.
			}
		})();
		return () => {
			alive = false;
		};
	}, []);

	const check = async () => {
		setBusy(true);
		setBlocked(false);
		const result = await recheck();
		setBusy(false);
		if (result.status === "blocked") setBlocked(true);
		else onFixed(result.result);
	};

	const copy = async () => {
		if (program && (await copyText(program))) {
			setCopied(true);
			setTimeout(() => setCopied(false), 1600);
		}
	};

	const steps = windows ? WINDOWS_STEPS : OTHER_STEPS;
	return (
		<Dialog
			title={t("backup.permission.title")}
			onClose={onClose}
			closeLabel={t("backup.permission.notNow")}
			className="permission-dialog"
		>
			<div className="dialog-body">
				<p>{t("backup.permission.intro")}</p>
				{shown && <p className="permission-path">{shown}</p>}
				<p>{t(windows ? "backup.permission.whyWindows" : "backup.permission.whyOther")}</p>
				<ol className="disclosure-steps permission-steps">
					{steps.map((step) => (
						<li key={step}>
							{t(step)}
							{step === "backup.permission.windowsStep3" && program && (
								<span className="permission-program">
									<code className="permission-path">{program}</code>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void copy()}
									>
										{copied ? (
											<Check aria-hidden="true" size={14} />
										) : (
											<Copy aria-hidden="true" size={14} />
										)}
										{t(
											copied
												? "backup.permission.copied"
												: "backup.permission.copy",
										)}
									</Button>
								</span>
							)}
						</li>
					))}
				</ol>
				<p>{t("backup.permission.instead")}</p>
				{blocked && (
					<p className="setting-problem" role="alert">
						{t("backup.permission.still")}
					</p>
				)}
			</div>
			<div className="dialog-actions">
				<Button type="button" disabled={busy} onClick={() => void check()}>
					<RefreshCw aria-hidden="true" size={16} />
					{t(busy ? "backup.permission.checking" : "backup.permission.check")}
				</Button>
				<Button type="button" variant="outline" onClick={onChooseOther}>
					<FolderOpen aria-hidden="true" size={16} />
					{t("backup.permission.other")}
				</Button>
				<Button type="button" variant="outline" onClick={onClose}>
					{t("backup.permission.notNow")}
				</Button>
			</div>
		</Dialog>
	);
}
