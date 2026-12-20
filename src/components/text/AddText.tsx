import { Check, FileText, ListPlus, Plus } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Dialog from "@/components/dialog/Dialog";
import { Button } from "@/components/ui/button";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { ENCODINGS, type Encoding } from "@/lib/textTyping/decode";
import { hasExampleTexts } from "@/lib/textTyping/examples";
import type { TextLibrary } from "@/lib/textTyping/library";
import AskAiText from "./AskAiText";
import ExampleTexts from "./ExampleTexts";
import { type ImportItem, importFiles, reimport } from "./importFiles";

/** The translation key for why a file could not be imported (`too-large` has its own key). */
const failureKey = (reason: string) =>
	(reason === "too-large"
		? "text.import.tooLarge"
		: `text.import.${reason}`) as "text.import.empty";

type Props = {
	library: TextLibrary;
	/** Told about every change to the library, so the list reloads. */
	onChanged: () => void;
	/** A short message for the toast. */
	notify: Notify;
};

/** Pasting or typing a text, and importing .txt files, with the result of each file. */
export default function AddText({ library, onChanged, notify }: Props) {
	const { t } = useLanguage();
	const id = useId();
	const [title, setTitle] = useState("");
	const [content, setContent] = useState("");
	const [busy, setBusy] = useState(false);
	const [items, setItems] = useState<ImportItem[]>([]);
	const [skipped, setSkipped] = useState(0);
	const fileInput = useRef<HTMLInputElement>(null);
	const [many, setMany] = useState(false);
	// Whether the three example texts are already in the library; asked when the window opens.
	const [haveExamples, setHaveExamples] = useState<boolean | null>(null);
	const refreshExamples = useCallback(
		() => hasExampleTexts(library).then(setHaveExamples),
		[library],
	);
	useEffect(() => {
		if (many) void refreshExamples().catch(() => setHaveExamples(false));
	}, [many, refreshExamples]);

	const add = async () => {
		if (busy) return;
		setBusy(true);
		try {
			const result = await library.add({ content, source: "paste", title });
			if (result.ok) {
				notify(
					t(result.duplicate ? "text.add.duplicate" : "text.add.done", {
						title: result.text.title,
					}),
				);
				if (!result.duplicate) {
					setContent("");
					setTitle("");
				}
				onChanged();
			} else {
				notify(
					t(
						result.reason === "blank"
							? "text.add.blank"
							: result.reason === "too-large"
								? "text.add.tooLarge"
								: "text.add.full",
					),
					"error",
				);
			}
		} finally {
			setBusy(false);
		}
	};

	const chosen = async (files: FileList | null) => {
		if (!files || files.length === 0 || busy) return;
		setBusy(true);
		try {
			const result = await importFiles(library, [...files]);
			setItems(result.items);
			setSkipped(result.skipped);
			onChanged();
		} finally {
			setBusy(false);
			// So choosing the same file again fires a change event.
			if (fileInput.current) fileInput.current.value = "";
		}
	};

	const retry = async (item: ImportItem, encoding: Encoding) => {
		const next = await reimport(library, item, encoding);
		setItems((all) => all.map((one) => (one.key === item.key ? next : one)));
		onChanged();
	};

	return (
		<section className="text-section" aria-labelledby={`${id}-add`}>
			<h2 id={`${id}-add`}>{t("text.add.title")}</h2>
			<div className="text-form">
				<label className="text-label" htmlFor={`${id}-title`}>
					{t("text.add.titleLabel")}
				</label>
				<input
					id={`${id}-title`}
					className="text-input"
					type="text"
					value={title}
					maxLength={80}
					onChange={(event) => setTitle(event.target.value)}
					autoComplete="off"
				/>
				<label className="text-label" htmlFor={`${id}-content`}>
					{t("text.add.contentLabel")}
				</label>
				<textarea
					id={`${id}-content`}
					className="text-input text-paste"
					rows={5}
					value={content}
					placeholder={t("text.add.placeholder")}
					onChange={(event) => setContent(event.target.value)}
					spellCheck={false}
				/>
				<div className="text-actions">
					<Button
						type="button"
						variant="default"
						disabled={busy || content.trim() === ""}
						onClick={() => void add()}
					>
						<Plus aria-hidden="true" size={18} />
						{t("text.add.button")}
					</Button>
					<Button type="button" variant="outline" onClick={() => setMany(true)}>
						<ListPlus aria-hidden="true" size={18} />
						{t("text.add.many")}
					</Button>
				</div>
			</div>

			<AskAiText notify={notify} />

			{many && (
				<Dialog title={t("text.add.many")} onClose={() => setMany(false)}>
					<div className="add-many-body">
						{haveExamples === false && (
							<p className="text-hint">{t("text.examples.hint")}</p>
						)}
						<div className="text-actions">
							{haveExamples === false && (
								<ExampleTexts
									bare
									library={library}
									onChanged={() => {
										onChanged();
										void refreshExamples().catch(() => undefined);
									}}
									notify={notify}
								/>
							)}
							<Button
								type="button"
								variant="outline"
								disabled={busy}
								onClick={() => fileInput.current?.click()}
							>
								<FileText aria-hidden="true" size={18} />
								{t("text.add.import")}
							</Button>
							<input
								ref={fileInput}
								className="sr-only"
								type="file"
								multiple
								accept=".txt,text/plain"
								tabIndex={-1}
								aria-label={t("text.add.import")}
								onChange={(event) => void chosen(event.target.files)}
							/>
						</div>
						<p className="text-hint">{t("text.add.importHint")}</p>
						{(items.length > 0 || skipped > 0) && (
							<div className="import-results">
								<div className="import-heading">
									<h3>{t("text.import.title")}</h3>
									<button
										type="button"
										className="text-link"
										onClick={() => {
											setItems([]);
											setSkipped(0);
										}}
									>
										{t("text.import.dismiss")}
									</button>
								</div>
								<ul>
									{items.map((item) => (
										<li
											key={item.key}
											className={
												item.outcome.kind === "failed"
													? "is-failed"
													: undefined
											}
										>
											<span className="import-name">{item.name}</span>
											<span className="import-outcome">
												{item.outcome.kind === "added" &&
													t("text.import.added", {
														title: item.outcome.title,
													})}
												{item.outcome.kind === "duplicate" &&
													t("text.import.duplicate", {
														title: item.outcome.title,
													})}
												{item.outcome.kind === "failed" &&
													t(failureKey(item.outcome.reason))}
											</span>
											{item.bytes && (
												<EncodingPicker
													item={item}
													onApply={(encoding) =>
														void retry(item, encoding)
													}
												/>
											)}
										</li>
									))}
								</ul>
								{skipped > 0 && (
									<p className="text-hint">{t("text.import.tooMany")}</p>
								)}
							</div>
						)}
						<div className="dialog-actions">
							<Button type="button" variant="outline" onClick={() => setMany(false)}>
								<Check aria-hidden="true" size={16} />
								{t("text.add.close")}
							</Button>
						</div>
					</div>
				</Dialog>
			)}
		</section>
	);
}

/**
 * A select and button to read a file again as another text encoding. It starts from the file's
 * current encoding, or windows-1252 if the file failed to decode, and shows the "looks garbled"
 * label only when the file did decode.
 */
function EncodingPicker({
	item,
	onApply,
}: {
	item: ImportItem;
	onApply: (encoding: Encoding) => void;
}) {
	const { t } = useLanguage();
	const id = useId();
	const current: Encoding =
		item.outcome.kind === "failed" ? "windows-1252" : item.outcome.encoding;
	const [choice, setChoice] = useState<Encoding>(current);
	return (
		<span className="import-encoding">
			{item.outcome.kind !== "failed" && (
				<label htmlFor={id}>{t("text.import.garbled")}</label>
			)}
			<span className="import-encoding-row">
				<select
					aria-label={t("text.import.readAs")}
					id={id}
					className="setting-select"
					value={choice}
					onChange={(event) => setChoice(event.target.value as Encoding)}
				>
					{ENCODINGS.map((encoding) => (
						<option key={encoding} value={encoding}>
							{t(`text.import.encoding.${encoding}` as "text.import.encoding.utf-8")}
						</option>
					))}
				</select>
				<Button type="button" variant="outline" size="sm" onClick={() => onApply(choice)}>
					{t("text.import.apply")}
				</Button>
			</span>
		</span>
	);
}
