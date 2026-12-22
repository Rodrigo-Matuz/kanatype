import { Dices, FilePlus, Keyboard, Pencil, Search, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Presence, Reveal } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/button";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { japaneseLang } from "@/lib/core/japanese";
import type { ChallengeLog } from "@/lib/storage/challengeLog";
import {
	type LibraryUsage,
	MAX_LIBRARY_BYTES,
	MAX_TEXTS,
	type TextLibrary,
	type TextSummary,
} from "@/lib/textTyping/library";
import ExampleTexts from "./ExampleTexts";
import RunsRow from "./RunsRow";

/** A size in bytes as B, KB or MB (KB has one decimal below 10 KB and none above; MB has one). */
export function formatSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The search box appears once the list is long enough to need it. */
const SEARCH_FROM = 6;
const SEARCH_DELAY_MS = 200;

type Props = {
	library: TextLibrary;
	texts: readonly TextSummary[];
	usage: LibraryUsage;
	/** Where earlier runs are read from (null where none are kept), and how many each text has. */
	challenges: ChallengeLog | null;
	runCounts: Record<string, number>;
	/** Whether the "last practised" dates mean anything (they are only kept while history is on). */
	showPractised: boolean;
	onPractise: (id: string) => void;
	onRandom: () => void;
	/** Takes the learner to the form for a new text (it lives on its own tab). */
	onAdd: () => void;
	onChanged: () => void;
	/** A short message for the toast. */
	notify: Notify;
};

/** The learner's texts: practise, rename, delete, and how much of the library is used. */
export default function LibraryList({
	library,
	texts,
	usage,
	challenges,
	runCounts,
	showPractised,
	onPractise,
	onRandom,
	onAdd,
	onChanged,
	notify,
}: Props) {
	const { language, t } = useLanguage();
	const id = useId();
	const [renaming, setRenaming] = useState<string | null>(null);
	const [draft, setDraft] = useState("");
	const [deleting, setDeleting] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [matches, setMatches] = useState<ReadonlySet<string> | null>(null);
	const searching = texts.length >= SEARCH_FROM && query.trim() !== "";
	// Asks the library which texts have every word typed, a moment after the typing stops and
	// again whenever the texts change.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `texts` is the reload trigger
	useEffect(() => {
		if (!searching) {
			setMatches(null);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(() => {
			void library.search(query).then((ids) => {
				if (!cancelled) setMatches(new Set(ids));
			});
		}, SEARCH_DELAY_MS);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [library, query, searching, texts]);
	const shown = searching && matches ? texts.filter((text) => matches.has(text.id)) : texts;
	const date = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(at));

	return (
		<section className="text-section" aria-labelledby={`${id}-library`}>
			<div className="text-section-head">
				<h2 id={`${id}-library`}>{t("text.library.title")}</h2>
				{texts.length > 1 && (
					<Button type="button" variant="outline" onClick={onRandom}>
						<Dices aria-hidden="true" size={18} />
						{t("text.library.random")}
					</Button>
				)}
			</div>
			{texts.length === 0 ? (
				<>
					<p className="text-hint">{t("text.library.empty")}</p>
					<div className="text-actions">
						<Button type="button" onClick={onAdd}>
							<FilePlus aria-hidden="true" size={18} />
							{t("text.add.title")}
						</Button>
					</div>
					<ExampleTexts library={library} onChanged={onChanged} notify={notify} />
				</>
			) : (
				<>
					{texts.length >= SEARCH_FROM && (
						<div className="text-search">
							<label className="sr-only" htmlFor={`${id}-search`}>
								{t("text.search.label")}
							</label>
							<div className="text-search-field">
								<Search aria-hidden="true" size={18} />
								<input
									id={`${id}-search`}
									className="text-input"
									type="search"
									value={query}
									placeholder={t("text.search.placeholder")}
									autoComplete="off"
									spellCheck={false}
									onChange={(event) => setQuery(event.target.value)}
								/>
							</div>
							{searching && matches && (
								<output className="text-hint">
									{shown.length === 0
										? t("text.search.none", { query: query.trim() })
										: t("text.search.count", {
												count: shown.length,
												total: texts.length,
											})}
								</output>
							)}
						</div>
					)}
					<ul className="text-list">
						<Presence tier="extra" mode="popLayout">
							{shown.map((text) => (
								<Reveal as="li" layout leaves key={text.id} className="text-row">
									{renaming === text.id ? (
										<form
											className="text-rename"
											onSubmit={(event) => {
												event.preventDefault();
												void library.rename(text.id, draft).then((ok) => {
													if (ok) {
														setRenaming(null);
														onChanged();
													}
												});
											}}
										>
											<label
												className="sr-only"
												htmlFor={`${id}-rename-${text.id}`}
											>
												{t("text.library.renameLabel")}
											</label>
											<input
												id={`${id}-rename-${text.id}`}
												className="text-input"
												value={draft}
												maxLength={80}
												// biome-ignore lint/a11y/noAutofocus: the learner just asked to rename this text
												autoFocus
												onChange={(event) => setDraft(event.target.value)}
												onKeyDown={(event) => {
													if (event.key === "Escape") {
														event.stopPropagation();
														setRenaming(null);
													}
												}}
											/>
											<Button
												type="submit"
												size="sm"
												variant="default"
												disabled={draft.trim() === ""}
											>
												{t("text.library.save")}
											</Button>
											<Button
												type="button"
												size="sm"
												variant="outline"
												onClick={() => setRenaming(null)}
											>
												{t("text.library.cancel")}
											</Button>
										</form>
									) : (
										<>
											<div className="text-row-copy">
												<h3 lang={japaneseLang(text.title)}>
													{text.title}
												</h3>
												<p>
													{t("text.library.meta", {
														characters: new Intl.NumberFormat(
															language,
														).format(text.graphemes),
														date: date(text.createdAt),
													})}
													{showPractised &&
														text.lastPracticedAt !== null &&
														` · ${t("text.library.practised", { date: date(text.lastPracticedAt) })}`}
												</p>
												{challenges && (runCounts[text.id] ?? 0) > 0 && (
													<RunsRow
														challenges={challenges}
														textId={text.id}
														count={runCounts[text.id] ?? 0}
													/>
												)}
											</div>
											{deleting === text.id ? (
												<div className="text-row-actions">
													<span className="text-ask">
														{t("text.library.deleteAsk", {
															title: text.title,
														})}
													</span>
													<Button
														type="button"
														size="sm"
														variant="default"
														onClick={() => {
															setDeleting(null);
															void library
																.remove(text.id)
																.then(onChanged);
														}}
													>
														{t("text.library.deleteYes")}
													</Button>
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => setDeleting(null)}
													>
														{t("text.library.deleteNo")}
													</Button>
												</div>
											) : (
												<div className="text-row-actions">
													<Button
														type="button"
														size="sm"
														variant="default"
														onClick={() => onPractise(text.id)}
													>
														<Keyboard aria-hidden="true" size={16} />
														{t("text.library.practise")}
													</Button>
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => {
															setDraft(text.title);
															setRenaming(text.id);
														}}
													>
														<Pencil aria-hidden="true" size={16} />
														{t("text.library.rename")}
													</Button>
													<Button
														type="button"
														size="sm"
														variant="danger"
														onClick={() => setDeleting(text.id)}
													>
														<Trash2 aria-hidden="true" size={16} />
														{t("text.library.delete")}
													</Button>
												</div>
											)}
										</>
									)}
								</Reveal>
							))}
						</Presence>
					</ul>
				</>
			)}
			<p className="text-hint">
				{t("text.library.usage", {
					count: usage.count,
					maxCount: MAX_TEXTS,
					size: formatSize(usage.bytes),
					maxSize: formatSize(MAX_LIBRARY_BYTES),
				})}
			</p>
		</section>
	);
}
