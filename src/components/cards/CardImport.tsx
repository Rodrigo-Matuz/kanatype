import { Check, ClipboardPaste, FileText, Sparkles } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Dialog from "@/components/dialog/Dialog";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { exampleCards, hasExampleCards } from "@/lib/cards/examples";
import { FORMAT_EXAMPLE, FORMAT_RULE_KEYS } from "@/lib/cards/formatHelp";
import { type CardImportItem, importCardFiles, importCardText } from "@/lib/cards/importFile";
import type { CardLibrary } from "@/lib/cards/library";
import type { IssueCode } from "@/lib/cards/parse";
import { keyed } from "@/lib/core/keyed";
import AskAi from "./AskAi";

const JSON_EXAMPLE = `{
  "deck": "Japanese::Food",
  "tags": "n5 food",
  "cards": [
    { "front": "すし", "back": "sushi" },
    { "front": "ごはん", "back": ["rice", "meal"] }
  ]
}`;

/** Issues shown per file; the rest are counted. */
const SHOWN_ISSUES = 5;

type Props = {
	library: CardLibrary;
	onChanged: () => void;
	onClose: () => void;
	notify: Notify;
};

/** Adding cards from files, pasted text or the built-in examples, with how to write them. */
export default function CardImport({ library, onChanged, onClose, notify }: Props) {
	const { t, language } = useLanguage();
	const id = useId();
	const fileInput = useRef<HTMLInputElement>(null);
	const [pasted, setPasted] = useState("");
	const [busy, setBusy] = useState(false);
	const [items, setItems] = useState<CardImportItem[]>([]);
	const [unread, setUnread] = useState(0);
	// Whether this language's example cards are already in the library (unknown until asked).
	const [haveExamples, setHaveExamples] = useState<boolean | null>(null);
	const refreshExamples = useCallback(
		() => library.decks().then((decks) => setHaveExamples(hasExampleCards(decks, language))),
		[library, language],
	);
	useEffect(() => {
		void refreshExamples().catch(() => setHaveExamples(false));
	}, [refreshExamples]);

	const run = async (work: () => Promise<void>) => {
		if (busy) return;
		setBusy(true);
		try {
			await work();
			onChanged();
			await refreshExamples().catch(() => undefined);
		} finally {
			setBusy(false);
		}
	};

	const addExamples = () =>
		run(async () => {
			const item = await importCardText(library, "examples", exampleCards(language).text);
			notify(
				t(item.added > 0 ? "cards.import.examplesAdded" : "cards.import.examplesHave", {
					count: item.added,
				}),
			);
		});

	return (
		<Dialog title={t("cards.import.title")} onClose={onClose}>
			<div className="add-many-body">
				{haveExamples === false && (
					<div className="card-examples">
						<p className="text-hint">
							{t("cards.import.examplesAgain", {
								count: exampleCards(language).count,
							})}
						</p>
						<div className="text-actions">
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								onClick={() => void addExamples()}
							>
								<Sparkles aria-hidden="true" size={16} />
								{t("cards.import.examples")}
							</Button>
						</div>
					</div>
				)}

				<AskAi notify={notify} />

				<div className="text-form">
					<div className="text-actions">
						<Button
							type="button"
							variant="outline"
							disabled={busy}
							onClick={() => fileInput.current?.click()}
						>
							<FileText aria-hidden="true" size={16} />
							{t("cards.import.files")}
						</Button>
						<input
							ref={fileInput}
							className="sr-only"
							type="file"
							multiple
							accept=".txt,.json,.csv,text/plain,application/json"
							tabIndex={-1}
							aria-label={t("cards.import.files")}
							onChange={(event) => {
								const files = event.target.files ? [...event.target.files] : [];
								if (files.length === 0) return;
								void run(async () => {
									const result = await importCardFiles(
										library,
										files.map((file) => ({
											name: file.name,
											bytes: async () =>
												new Uint8Array(await file.arrayBuffer()),
										})),
									);
									setItems(result.items);
									setUnread(result.unread);
								}).finally(() => {
									// So choosing the same file again fires a change event.
									if (fileInput.current) fileInput.current.value = "";
								});
							}}
						/>
					</div>
					<label className="text-label" htmlFor={`${id}-paste`}>
						{t("cards.import.pasteLabel")}
					</label>
					<textarea
						id={`${id}-paste`}
						className="text-input text-paste"
						rows={4}
						value={pasted}
						placeholder={"犬::dog|hound"}
						spellCheck={false}
						onChange={(event) => setPasted(event.target.value)}
					/>
					<div className="text-actions">
						<Button
							type="button"
							variant="default"
							disabled={busy || pasted.trim() === ""}
							onClick={() =>
								void run(async () => {
									const item = await importCardText(
										library,
										t("cards.import.pasted"),
										pasted,
									);
									setItems([item]);
									setUnread(0);
									if (item.added > 0 && item.issues.length === 0) setPasted("");
								})
							}
						>
							<ClipboardPaste aria-hidden="true" size={16} />
							{t("cards.import.pasteButton")}
						</Button>
					</div>
				</div>

				<Disclosure className="card-format" title={t("cards.import.formatTitle")}>
					<div className="card-format-body">
						<ul>
							{FORMAT_RULE_KEYS.map((key) => (
								<li key={key}>{t(key)}</li>
							))}
						</ul>
						<p className="text-label">{t("cards.import.format.exampleText")}</p>
						<pre className="card-format-code" lang="ja">
							{FORMAT_EXAMPLE}
						</pre>
						<p className="text-label">{t("cards.import.format.exampleJson")}</p>
						<pre className="card-format-code" lang="ja">
							{JSON_EXAMPLE}
						</pre>
					</div>
				</Disclosure>

				{(items.length > 0 || unread > 0) && (
					<div className="import-results">
						<div className="import-heading">
							<h3>{t("cards.import.results")}</h3>
							<button
								type="button"
								className="text-link"
								onClick={() => {
									setItems([]);
									setUnread(0);
								}}
							>
								{t("cards.import.dismiss")}
							</button>
						</div>
						<ul>
							{keyed(items, (item) => item.name).map(({ key, entry: item }) => (
								<li key={key} className={item.failed ? "is-failed" : undefined}>
									<span className="import-name">{item.name}</span>
									<span className="import-outcome">
										{item.failed
											? t(`cards.import.failed.${item.failed}`)
											: t("cards.import.outcome", {
													added: item.added,
													duplicates: item.duplicates,
												})}
										{item.skipped > 0 &&
											` ${t("cards.import.full", { count: item.skipped })}`}
									</span>
									{item.issues.length > 0 && (
										<ul className="import-issues">
											{item.issues.slice(0, SHOWN_ISSUES).map((issue) => (
												<li key={`${issue.line}-${issue.code}`}>
													{issue.line > 0 &&
														`${t("cards.import.line", { line: issue.line })}: `}
													{t(
														`cards.form.issue.${issue.code satisfies IssueCode}`,
													)}
												</li>
											))}
											{item.issues.length > SHOWN_ISSUES && (
												<li>
													{t("cards.import.moreIssues", {
														count: item.issues.length - SHOWN_ISSUES,
													})}
												</li>
											)}
										</ul>
									)}
								</li>
							))}
						</ul>
						{unread > 0 && <p className="text-hint">{t("cards.import.tooMany")}</p>}
					</div>
				)}
				<div className="dialog-actions">
					<Button type="button" variant="outline" onClick={onClose}>
						<Check aria-hidden="true" size={16} />
						{t("cards.form.close")}
					</Button>
				</div>
			</div>
		</Dialog>
	);
}
