import { useEffect, useState } from "react";
import Dialog from "@/components/Dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { Shown } from "@/lib/mcp/session";
import type { CardView, Change } from "@/lib/mcp/tools";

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
	const shown = change.sample.length;
	return (
		<>
			<ul className="mcp-cards">
				{change.sample.map((card, index) => (
					// The same card can appear twice in a list the assistant sends.
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed preview, never reordered
					<CardLine key={`${index}-${card.question}`} card={card} />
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

function title(
	change: Change,
	t: ReturnType<typeof useLanguage>["t"],
	count: (n: number) => string,
) {
	if (change.kind === "update") return t("mcp.confirm.update");
	if (change.kind === "add_text") return t("mcp.confirm.addText");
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
		<Dialog title={title(shown.change, t, count)} onClose={() => shown.decide("deny")}>
			<p className="text-hint">
				{t(
					shown.change.kind === "add_text"
						? "mcp.confirm.introText"
						: "mcp.confirm.intro",
				)}
			</p>
			<Summary change={shown.change} />
			{shown.change.kind === "delete" && (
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
