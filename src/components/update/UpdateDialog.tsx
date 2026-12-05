import { isTauri } from "@tauri-apps/api/core";
import { Copy, Download, ExternalLink, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/clipboard";
import { NIX_UPDATE_COMMAND, releaseUrl } from "@/lib/update/updater";
import ReleaseNotes from "./ReleaseNotes";
import { useUpdate } from "./UpdateProvider";

async function openExternal(url: string) {
	if (isTauri()) {
		const { openUrl } = await import("@tauri-apps/plugin-opener");
		await openUrl(url);
	} else {
		globalThis.open?.(url, "_blank", "noopener,noreferrer");
	}
}

type Props = {
	onClose: () => void;
	notify: (message: string, tone?: "success" | "error") => void;
};

/**
 * The update card: version in the header, release notes in the body, and in the footer what
 * this installation can do (update here, the Nix command, or a pointer to the package manager).
 */
export default function UpdateDialog({ onClose, notify }: Props) {
	const { t } = useLanguage();
	const { updater, state } = useUpdate();
	const titleId = useId();
	const closeButton = useRef<HTMLButtonElement>(null);
	useEffect(() => closeButton.current?.focus(), []);
	// Android: installing needs "Install unknown apps" for KanataType. Re-check whenever the
	// user comes back from the settings screen.
	const permission = updater?.permission ?? null;
	const [allowed, setAllowed] = useState<boolean | null>(permission ? null : true);
	useEffect(() => {
		if (!permission) return;
		const refresh = () => {
			void permission.granted().then(setAllowed, () => setAllowed(true));
		};
		refresh();
		globalThis.document?.addEventListener("visibilitychange", refresh);
		return () => globalThis.document?.removeEventListener("visibilitychange", refresh);
	}, [permission]);
	if (!("candidate" in state)) return null;
	const { candidate, action, kind } = state;
	const busy = state.status === "downloading" || state.status === "installing";
	const releasePage = () => void openExternal(releaseUrl(candidate.version));
	const releaseButton = (
		<Button type="button" variant="outline" onClick={releasePage}>
			<ExternalLink aria-hidden="true" size={16} />
			{t("update.releasePage")}
		</Button>
	);

	let footer: React.ReactNode;
	if (action === "install") {
		// One explanation at a time: the permission step replaces the generic one.
		const needsPermission = allowed === false && !busy && state.status !== "failed";
		const percent =
			state.status === "downloading" && state.progress !== null
				? Math.round(state.progress * 100)
				: null;
		footer = (
			<>
				<p>
					{state.status === "failed"
						? t("update.footer.failed")
						: state.status === "installing"
							? t(
									kind === "android-apk"
										? "update.installingAndroid"
										: "update.installing",
								)
							: state.status === "downloading"
								? percent === null
									? t("update.downloading")
									: t("update.downloadingPercent", { percent })
								: needsPermission
									? t("update.permission.explain")
									: t(
											kind === "android-apk"
												? "update.footer.installAndroid"
												: "update.footer.install",
										)}
				</p>
				{state.status === "downloading" && (
					<progress
						max={100}
						value={percent ?? undefined}
						aria-label={t("update.downloading")}
					/>
				)}
				<div className="dialog-actions">
					{state.status === "failed" && releaseButton}
					{needsPermission ? (
						<Button type="button" onClick={() => void permission?.request()}>
							<ShieldCheck aria-hidden="true" size={16} />
							{t("update.permission.allow")}
						</Button>
					) : (
						<Button
							type="button"
							disabled={busy || allowed === null}
							onClick={() => void updater?.install()}
						>
							<Download aria-hidden="true" size={16} />
							{state.status === "failed"
								? t("update.retry")
								: t("update.install", { version: candidate.version })}
						</Button>
					)}
				</div>
			</>
		);
	} else if (action === "nix") {
		footer = (
			<>
				<p>{t("update.footer.nix")}</p>
				<code className="update-command">{NIX_UPDATE_COMMAND}</code>
				<div className="dialog-actions">
					<Button
						type="button"
						onClick={async () => {
							const copied = await copyText(NIX_UPDATE_COMMAND);
							notify(
								copied ? t("update.nixCopied") : t("update.copyFailed"),
								copied ? "success" : "error",
							);
						}}
					>
						<Copy aria-hidden="true" size={16} />
						{t("update.copyCommand")}
					</Button>
				</div>
			</>
		);
	} else {
		footer = (
			<>
				<p>{t(`update.footer.${action}`)}</p>
				<div className="dialog-actions">{releaseButton}</div>
			</>
		);
	}

	return (
		<div
			className="dialog-backdrop"
			onPointerDown={(event) => {
				if (event.target === event.currentTarget && !busy) onClose();
			}}
		>
			<div
				className="dialog-card update-card"
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				onKeyDown={(event) => {
					if (event.key === "Escape" && !busy) {
						event.stopPropagation();
						onClose();
					}
				}}
			>
				<header className="update-card-header">
					<div>
						<h2 id={titleId}>
							{t("update.newVersion", { version: candidate.version })}
						</h2>
						<p>{t("update.installed", { version: candidate.currentVersion })}</p>
					</div>
					<Button
						ref={closeButton}
						type="button"
						variant="ghost"
						size="icon-sm"
						aria-label={t("update.close")}
						disabled={busy}
						onClick={onClose}
					>
						<X aria-hidden="true" size={18} />
					</Button>
				</header>
				<div className="update-card-body">
					{candidate.notes.trim() ? (
						<ReleaseNotes markdown={candidate.notes} />
					) : (
						<p>{t("update.noNotes")}</p>
					)}
				</div>
				<footer className="update-card-footer">{footer}</footer>
			</div>
		</div>
	);
}
