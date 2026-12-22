import {
	ArchiveRestore,
	CloudOff,
	Download,
	HardDrive,
	History,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import AutoBackupBlock from "@/components/privacy/AutoBackupBlock";
import DeleteLearningDataDialog from "@/components/privacy/DeleteLearningDataDialog";
import RestoreBackupDialog from "@/components/privacy/RestoreBackupDialog";
import { Group, SectionNav, Setting, section } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import RichText from "@/components/ui/rich-text";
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

/** One of the three facts at the top of the page: an icon, what it is about and its short answer. */
function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
	return (
		<div className="data-fact">
			<span className="data-fact-icon" aria-hidden="true">
				{icon}
			</span>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	);
}

type Props = {
	/** Clears the practice algorithm's progress (local storage, every build). */
	onResetProgress: () => void;
};

/**
 * Explains what the app collects and stores, and manages the learning history. Laid out like the
 * settings page: three facts at the top, then numbered groups with a side navigation: what is kept,
 * the history (its state, retry or export when the database is unusable), automatic backup to a
 * folder and restore from a backup, and deleting it or starting a new one, each after a
 * confirmation. `onResetProgress` is called when everything is deleted.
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
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});
	const sections = [
		section("data-kept", "data.group.kept.title"),
		section("data-history", "data.group.history.title"),
		...(caps.history ? [section("data-backup", "data.group.backup.title")] : []),
		section("data-delete", "data.group.delete.title"),
	];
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
			<PageMain className="settings-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("data.eyebrow")}</p>
					<Headline>{t("data.title")}</Headline>
					<p>{t("data.intro")}</p>
				</div>

				<dl className="data-facts">
					<Fact
						icon={<History size={18} />}
						label={t("data.glance.history.label")}
						value={
							caps.history
								? t(recording ? "settings.on" : "settings.off")
								: t("data.glance.history.na")
						}
					/>
					<Fact
						icon={<HardDrive size={18} />}
						label={t("data.glance.stored.label")}
						value={t("data.glance.stored.value")}
					/>
					<Fact
						icon={<CloudOff size={18} />}
						label={t("data.glance.sent.label")}
						value={t("data.glance.sent.value")}
					/>
				</dl>

				<div className="settings-layout">
					<SectionNav sections={sections} />
					<div className="settings-content">
						<Group
							id="data-kept"
							title={t("data.group.kept.title")}
							description={t("data.group.kept.description")}
						>
							<Setting
								title={t("data.collected.title")}
								description={
									<>
										<RichText
											markdown={t(
												recording && caps.history
													? "data.collected.on"
													: "data.collected.off",
											)}
										/>
										{caps.history && (
											<>
												<RichText markdown={t("data.collected.fields")} />
												<RichText markdown={t("data.collected.never")} />
												<p>
													<Link className="text-link" to="/settings">
														{t("data.collected.switch")}
													</Link>
												</p>
											</>
										)}
									</>
								}
								{...ids("collected")}
							>
								{null}
							</Setting>
							<Setting
								title={t("data.stored.title")}
								description={
									<>
										<RichText markdown={storage} />
										<RichText markdown={t("data.stored.prefs")} />
									</>
								}
								{...ids("stored")}
							>
								{null}
							</Setting>
							<Setting
								title={t("data.leaves.title")}
								description={
									<>
										<RichText markdown={t("data.leaves.nothing")} />
										{caps.updates && (
											<RichText markdown={t("data.leaves.updates")} />
										)}
										<RichText markdown={t("data.leaves.ai")} />
									</>
								}
								{...ids("leaves")}
							>
								{null}
							</Setting>
						</Group>

						<Group
							id="data-history"
							title={t("data.group.history.title")}
							description={t("data.group.history.description")}
						>
							<Setting
								title={t("data.history.title")}
								stacked={stats.state === "ready" || stats.state === "unavailable"}
								description={
									<>
										{stats.state === "unsupported" && (
											<p>{t("data.history.browser")}</p>
										)}
										{stats.state === "empty" && (
											<p>{t("data.history.empty")}</p>
										)}
										{stats.state === "loading" && (
											<p>{t("data.history.loading")}</p>
										)}
										{stats.state === "unavailable" && (
											<>
												<p>{t(`data.problem.${stats.problem}`)}</p>
												{stats.reason !== "" && (
													<p className="data-reason">
														{t("data.problem.details")}{" "}
														<code>{stats.reason}</code>
													</p>
												)}
											</>
										)}
										{stats.state === "ready" && (
											<>
												<RichText markdown={t("data.history.retention")} />
												<RichText markdown={t("data.export.note")} />
											</>
										)}
									</>
								}
								{...ids("history")}
							>
								{stats.state === "unavailable" && (
									<div className="data-actions">
										<Button
											type="button"
											variant="outline"
											onClick={() =>
												void retry().then((ok) =>
													show(
														t(
															ok
																? "data.retry.ok"
																: "data.retry.failed",
														),
													),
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
							</Setting>
						</Group>

						{caps.history && (
							<Group
								id="data-backup"
								title={t("data.group.backup.title")}
								description={t("data.group.backup.description")}
							>
								{caps.autoBackup && (
									<AutoBackupBlock
										onMessage={show}
										onRestore={(name) =>
											void fromFolder(name).then((chosen) => {
												if (chosen.status === "ready") setBackup(chosen);
												else if (chosen.status === "refused") {
													show(
														t(`data.restore.refused.${chosen.problem}`),
													);
												}
											})
										}
									/>
								)}
								<Setting
									title={t("data.restore.title")}
									description={
										<RichText markdown={t("data.restore.description")} />
									}
									{...ids("restore")}
								>
									<Button
										type="button"
										variant="outline"
										aria-haspopup="dialog"
										aria-describedby={`${id}-restore-text`}
										onClick={() =>
											void choose().then((chosen) => {
												if (chosen.status === "ready") setBackup(chosen);
												else if (chosen.status === "refused") {
													show(
														t(`data.restore.refused.${chosen.problem}`),
													);
												}
											})
										}
									>
										<ArchiveRestore aria-hidden="true" size={16} />
										{t("data.restore.button")}
									</Button>
								</Setting>
							</Group>
						)}

						<Group
							id="data-delete"
							title={t("data.group.delete.title")}
							description={t("data.group.delete.description")}
						>
							<Setting
								title={t("data.delete.block.title")}
								description={
									<RichText markdown={t("data.delete.block.description")} />
								}
								{...ids("delete")}
							>
								<Button
									type="button"
									variant="danger"
									aria-haspopup="dialog"
									aria-describedby={`${id}-delete-text`}
									onClick={() => setConfirming("delete")}
								>
									<Trash2 aria-hidden="true" size={16} />
									{t("data.delete.button")}
								</Button>
							</Setting>
						</Group>
					</div>
				</div>
			</PageMain>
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
