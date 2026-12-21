import { useEffect, useState } from "react";
import Dialog from "@/components/dialog/Dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { keyed } from "@/lib/core/keyed";
import type { Shown } from "@/lib/mcp/session";
import type { CardView, Change } from "@/lib/mcp/tools";

/**
 * One card in the confirmation list: its question, its answers (or a "no answer" note), and its
 * folder and labels. The folder separator `::` is shown as ›.
 */
function CardLine({ card }: { card: CardView }) {
	const { t } = useLanguage();
	return (
		<li className="mcp-card">
			<span className="mcp-card-question" lang="ja">
				{card.question}
			</span>
			<span className="mcp-card-answers" lang="ja">
				{card.answers.length > 0 ? card.answers.join(" · ") : t("mcp.confirm.noAnswer")}
			</span>
			<span className="mcp-card-meta">
				{card.folder === ""
					? t("mcp.confirm.noFolder")
					: card.folder.split("::").join(" › ")}
				{card.labels.length > 0 &&
					` · ${card.labels.map((label) => `#${label}`).join(" ")}`}
			</span>
		</li>
	);
}

/**
 * What the dialog shows for a pending change: before and after for a card update, the edits (and
 * how many are not shown) for a text update, a preview for a new text, and otherwise a sample of
 * the affected cards or texts with how many more there are.
 */
function Summary({ change }: { change: Change }) {
	const { language, t } = useLanguage();
	const count = (n: number) => n.toLocaleString(language);
	if (change.kind === "update") {
		return (
			<>
				<p className="mcp-label">{t("mcp.confirm.before")}</p>
				<ul className="mcp-cards">
					<CardLine card={change.before} />
				</ul>
				<p className="mcp-label">{t("mcp.confirm.after")}</p>
				<ul className="mcp-cards">
					<CardLine card={change.after} />
				</ul>
			</>
		);
	}
	if (change.kind === "update_text") {
		return (
			<>
				<p className="mcp-label">{change.title}</p>
				{change.newTitle !== null && (
					<p>
						{t("mcp.confirm.newTitle")} <strong>{change.newTitle}</strong>
					</p>
				)}
				<p className="text-hint">
					{t("mcp.confirm.sizeChange", {
						before: count(change.before),
						after: count(change.after),
					})}
				</p>
				{change.edits.map((edit, index) => (
					// The same wording can be edited twice in one call.
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed preview, never reordered
					<div key={index} className="mcp-edit">
						{edit.kind === "replace" && (
							<>
								<p className="mcp-label">{t("mcp.confirm.replace")}</p>
								<p className="mcp-text-preview" lang="ja">
									{edit.from}
								</p>
								<p className="mcp-label">{t("mcp.confirm.with")}</p>
								<p className="mcp-text-preview" lang="ja">
									{edit.to === "" ? t("mcp.confirm.nothing") : edit.to}
								</p>
							</>
						)}
						{edit.kind === "append" && (
							<>
								<p className="mcp-label">{t("mcp.confirm.append")}</p>
								<p className="mcp-text-preview" lang="ja">
									{edit.text}
								</p>
							</>
						)}
						{edit.kind === "rewrite" && (
							<>
								<p className="mcp-label">{t("mcp.confirm.rewrite")}</p>
								<p className="mcp-text-preview" lang="ja">
									{edit.preview}
								</p>
							</>
						)}
					</div>
				))}
				{change.moreEdits > 0 && (
					<p className="text-hint">
						{t("mcp.confirm.more", { count: count(change.moreEdits) })}
					</p>
				)}
			</>
		);
	}
	if (change.kind === "add_text") {
		const { text } = change;
		return (
			<>
				<p className="mcp-label">{text.title}</p>
				<p className="text-hint">
					{t("mcp.confirm.characters", { count: count(text.characters) })}
				</p>
				<p className="mcp-text-preview" lang="ja">
					{text.preview}
					{text.cut && "…"}
				</p>
			</>
		);
	}
	if (change.kind === "delete_text") {
		return (
			<>
				<ul className="mcp-cards">
					{keyed(change.sample, (text) => text.title).map(({ key, entry: text }) => (
						// Two texts can share a title; `keyed` tells them apart.
						<li key={key} className="mcp-card">
							<strong>{text.title}</strong>{" "}
							<span className="text-hint">
								{t("mcp.confirm.characters", { count: count(text.characters) })}
							</span>
						</li>
					))}
				</ul>
				{change.total > change.sample.length && (
					<p className="text-hint">
						{t("mcp.confirm.more", {
							count: count(change.total - change.sample.length),
						})}
					</p>
				)}
			</>
		);
	}
	const shown = change.sample.length;
	return (
		<>
			<ul className="mcp-cards">
				{keyed(change.sample, (card) => card.question).map(({ key, entry: card }) => (
					// The same card can appear twice in a list the assistant sends.
					<CardLine key={key} card={card} />
				))}
			</ul>
			{change.total > shown && (
				<p className="text-hint">
					{t("mcp.confirm.more", { count: count(change.total - shown) })}
				</p>
			)}
		</>
	);
}

/**
 * The dialog title for a change; the count appears in it when more than one card or text is
 * affected.
 */
function title(
	change: Change,
	t: ReturnType<typeof useLanguage>["t"],
	count: (n: number) => string,
) {
	if (change.kind === "update") return t("mcp.confirm.update");
	if (change.kind === "add_text") return t("mcp.confirm.addText");
	if (change.kind === "update_text") return t("mcp.confirm.updateText");
	if (change.kind === "delete_text") {
		return change.total === 1
			? t("mcp.confirm.deleteOneText")
			: t("mcp.confirm.deleteTexts", { count: count(change.total) });
	}
	if (change.kind === "add") {
		return change.total === 1
			? t("mcp.confirm.addOne")
			: t("mcp.confirm.add", { count: count(change.total) });
	}
	return change.total === 1
		? t("mcp.confirm.deleteOne")
		: t("mcp.confirm.delete", { count: count(change.total) });
}

/**
 * Asks the learner before an AI assistant changes their cards: what will change, and how long the
 * question stays open. Declining is the default action (Escape, a click outside, the first button).
 */
export default function McpConfirmDialog({ shown }: { shown: Shown }) {
	const { language, t } = useLanguage();
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);
	const seconds = Math.max(0, Math.ceil((shown.deadline - now) / 1000));
	const count = (n: number) => n.toLocaleString(language);
	return (
		<Dialog
			title={title(shown.change, t, count)}
			onClose={() => shown.decide("deny")}
			closeLabel={t("mcp.confirm.deny")}
		>
			<p className="text-hint">
				{t(
					shown.change.kind === "add_text"
						? "mcp.confirm.introText"
						: shown.change.kind === "update_text"
							? "mcp.confirm.introEditText"
							: shown.change.kind === "delete_text"
								? "mcp.confirm.introDeleteText"
								: "mcp.confirm.intro",
				)}
			</p>
			<Summary change={shown.change} />
			{(shown.change.kind === "delete" ||
				shown.change.kind === "delete_text" ||
				shown.change.kind === "update_text") && (
				<p className="text-note">{t("mcp.confirm.undone")}</p>
			)}
			<p className="text-hint" role="timer">
				{t("mcp.confirm.wait", { seconds: count(seconds) })}
			</p>
			<div className="dialog-actions">
				<Button type="button" variant="outline" onClick={() => shown.decide("deny")}>
					{t("mcp.confirm.deny")}
				</Button>
				<Button type="button" variant="default" onClick={() => shown.decide("allow")}>
					{t("mcp.confirm.allow")}
				</Button>
			</div>
		</Dialog>
	);
}
