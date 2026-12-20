import { ArchiveRestore, Download, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import AutoBackupBlock from "@/components/privacy/AutoBackupBlock";
import DeleteLearningDataDialog from "@/components/privacy/DeleteLearningDataDialog";
import RestoreBackupDialog from "@/components/privacy/RestoreBackupDialog";
import { Button } from "@/components/ui/button";
import { Toast, useToast } from "@/components/ui/toast";
import { useHistoryStats } from "@/hooks/storage/useHistoryStats";
import { type ChosenBackup, useRestore } from "@/hooks/storage/useRestore";
import { useLanguage } from "@/i18n/LanguageProvider";
import { recordHistory, usePreference } from "@/lib/core/preferences";
import { capabilities } from "@/lib/platform/platform";

/** Bytes as KB or MB, with one decimal where it helps. */
export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A titled section of the page. */
function Block({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="data-block">
			<h2>{title}</h2>
			<div className="data-body">{children}</div>
		</section>
	);
}

type Props = {
	/** Clears the practice algorithm's progress (local storage, every build). */
	onResetProgress: () => void;
};

/**
 * Explains what the app collects and stores, and manages the learning history: its state, retry or
 * export when the database is unusable, automatic backup to a folder (desktop and Android), restore from a
 * backup, and deleting it or starting a new one, each after a confirmation. `onResetProgress` is called when everything is deleted.
 */
export default function PrivacyDataPage({ onResetProgress }: Props) {
	const { t, language } = useLanguage();
	const caps = capabilities();
	const [recording] = usePreference(recordHistory);
	const { stats, deleteAll, exportAll, retry, exportRecoverable, startNew, refresh } =
		useHistoryStats();
	const { choose, fromFolder, restore } = useRestore();
	const [backup, setBackup] = useState<Extract<ChosenBackup, { status: "ready" }> | null>(null);
	const [confirming, setConfirming] = useState<"delete" | "reset" | null>(null);
	const { toast, show } = useToast();
	const date = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(at));
	const storage = caps.androidApp
		? t("data.where.android")
		: caps.desktopApp
			? t("data.where.desktop")
			: t("data.where.browser");

	return (
		<div className="app-shell settings-shell">
			<Header mode="settings" />
			<main className="settings-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("data.eyebrow")}</p>
					<h1>{t("data.title")}</h1>
					<p>{t("data.intro")}</p>
				</div>

				<div className="data-list">
					<Block title={t("data.collected.title")}>
						<p>
							{t(
								recording && caps.history
									? "data.collected.on"
									: "data.collected.off",
							)}
						</p>
						{caps.history && (
							<>
								<p>{t("data.collected.fields")}</p>
								<p>{t("data.collected.never")}</p>
							</>
						)}
						{caps.history && (
							<p>
								<Link to="/settings">{t("data.collected.switch")}</Link>
							</p>
						)}
					</Block>

					<Block title={t("data.stored.title")}>
						<p>{storage}</p>
						<p>{t("data.stored.prefs")}</p>
					</Block>

					<Block title={t("data.leaves.title")}>
						<p>{t("data.leaves.nothing")}</p>
						{caps.updates && <p>{t("data.leaves.updates")}</p>}
						<p>{t("data.leaves.ai")}</p>
					</Block>

					<Block title={t("data.history.title")}>
						{stats.state === "unsupported" && <p>{t("data.history.browser")}</p>}
						{stats.state === "empty" && <p>{t("data.history.empty")}</p>}
						{stats.state === "loading" && <p>{t("data.history.loading")}</p>}
						{stats.state === "unavailable" && (
							<>
								<p>{t(`data.problem.${stats.problem}`)}</p>
								{stats.reason !== "" && (
									<p className="data-reason">
										{t("data.problem.details")} <code>{stats.reason}</code>
									</p>
								)}
								<div className="data-actions">
									<Button
										type="button"
										variant="outline"
										onClick={() =>
											void retry().then((ok) =>
												show(t(ok ? "data.retry.ok" : "data.retry.failed")),
											)
										}
									>
										<RefreshCw aria-hidden="true" size={16} />
										{t("data.retry.button")}
									</Button>
									{(stats.problem === "corrupt" ||
										stats.problem === "failed" ||
										stats.problem === "newer") && (
										<Button
											type="button"
											variant="outline"
											onClick={() =>
												void exportRecoverable().then((result) => {
													if (result !== "cancelled")
														show(t(`data.recover.${result}`));
												})
											}
										>
											<Download aria-hidden="true" size={16} />
											{t("data.recover.button")}
										</Button>
									)}
									{(stats.problem === "corrupt" ||
										stats.problem === "failed") && (
										<Button
											type="button"
											variant="danger"
											aria-haspopup="dialog"
											onClick={() => setConfirming("reset")}
										>
											<Trash2 aria-hidden="true" size={16} />
											{t("data.reset.button")}
										</Button>
									)}
								</div>
							</>
						)}
						{stats.state === "ready" && (
							<>
								<dl className="data-counts">
									<div>
										<dt>{t("data.history.answers")}</dt>
										<dd>{stats.counts.attempts}</dd>
									</div>
									<div>
										<dt>{t("data.history.sessions")}</dt>
										<dd>{stats.counts.sessions}</dd>
									</div>
									<div>
										<dt>{t("data.history.days")}</dt>
										<dd>{stats.counts.days}</dd>
									</div>
									<div>
										<dt>{t("data.history.size")}</dt>
										<dd>{formatBytes(stats.sizeBytes)}</dd>
									</div>
									{stats.since !== null && (
										<div>
											<dt>{t("data.history.since")}</dt>
											<dd>{date(stats.since)}</dd>
										</div>
									)}
								</dl>
								<p>{t("data.history.retention")}</p>
								<p>{t("data.export.note")}</p>
								<div className="data-actions">
									<Button
										type="button"
										variant="outline"
										onClick={() =>
											void exportAll().then((result) => {
												if (result !== "cancelled") {
													show(
														t(
															result === "saved"
																? "data.export.done"
																: "data.export.failed",
														),
													);
												}
											})
										}
									>
										<Download aria-hidden="true" size={16} />
										{t("data.export.button")}
									</Button>
								</div>
							</>
						)}
					</Block>
					{caps.autoBackup && (
						<AutoBackupBlock
							onMessage={show}
							onRestore={(name) =>
								void fromFolder(name).then((chosen) => {
									if (chosen.status === "ready") setBackup(chosen);
									else if (chosen.status === "refused") {
										show(t(`data.restore.refused.${chosen.problem}`));
									}
								})
							}
						/>
					)}
					{caps.history && (
						<Block title={t("data.restore.title")}>
							<p>{t("data.restore.description")}</p>
							<div className="data-actions">
								<Button
									type="button"
									variant="outline"
									aria-haspopup="dialog"
									onClick={() =>
										void choose().then((chosen) => {
											if (chosen.status === "ready") setBackup(chosen);
											else if (chosen.status === "refused") {
												show(t(`data.restore.refused.${chosen.problem}`));
											}
										})
									}
								>
									<ArchiveRestore aria-hidden="true" size={16} />
									{t("data.restore.button")}
								</Button>
							</div>
						</Block>
					)}
					<Block title={t("data.delete.block.title")}>
						<p>{t("data.delete.block.description")}</p>
						<div className="data-actions">
							<Button
								type="button"
								variant="danger"
								aria-haspopup="dialog"
								onClick={() => setConfirming("delete")}
							>
								<Trash2 aria-hidden="true" size={16} />
								{t("data.delete.button")}
							</Button>
						</div>
					</Block>
				</div>
			</main>
			<Toast toast={toast} />
			<ScrollToTop />
			{backup && (
				<RestoreBackupDialog
					summary={backup.summary}
					onCancel={() => setBackup(null)}
					onConfirm={() => {
						const { data } = backup;
						setBackup(null);
						void restore(data).then((result) => {
							refresh();
							show(
								t(result === "done" ? "data.restore.done" : "data.restore.failed"),
							);
						});
					}}
				/>
			)}
			{confirming && (
				<DeleteLearningDataDialog
					variant={confirming}
					onCancel={() => setConfirming(null)}
					onConfirm={() => {
						const variant = confirming;
						setConfirming(null);
						if (variant === "reset") {
							void startNew().then((ok) =>
								show(t(ok ? "data.reset.done" : "data.reset.failed")),
							);
						} else {
							void deleteAll(onResetProgress).then((result) =>
								show(
									t(
										result === "done"
											? "data.delete.done"
											: "data.delete.partial",
									),
								),
							);
						}
					}}
				/>
			)}
		</div>
	);
}
