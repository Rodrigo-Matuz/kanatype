import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { AnimatedDetails } from "@/components/motion/AnimatedDetails";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import { CharacterSection } from "@/components/practice/CharacterSection";
import { SettingSwitch } from "@/components/settings/parts";
import { InfoButton, InfoPanel, useInfo } from "@/components/ui/info";
import { Toast, useToast } from "@/components/ui/toast";
import { getDataByTypes } from "@/data";
import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { curriculumKanji } from "@/data/practice-pool";
import { useElementWidth } from "@/hooks/ui/useElementWidth";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { Language } from "@/i18n/translation";
import { referenceCopyAll, usePreference } from "@/lib/core/preferences";
import { copyText } from "@/lib/platform/clipboard";
import { systemConfirmsCopy, touchFirst } from "@/lib/platform/platform";
import { normalizeMeaningAnswer } from "@/lib/practice/practice";
import { promptText } from "@/lib/practice/prompt";
import { readingAnswers } from "@/lib/practice/readingLabel";
import { copyTextFor } from "@/lib/reference/copyText";
import type { JapaneseItem, KanaItem } from "@/types";

/** The page width from which two kana rows fit side by side (two rows of five 72px tiles and the gaps). */
const TWO_COLUMN_MIN_WIDTH = 900;

const allItems: JapaneseItem[] = [...getDataByTypes(["hiragana", "katakana"]), ...curriculumKanji];

/**
 * The items that match a search: for kanji the character, a meaning in `language`, a reading or a
 * level such as `n3`; for kana the character or a romaji reading. A blank query returns all items.
 */
export function filterReferenceItems(
	items: JapaneseItem[],
	query: string,
	language: Language,
): JapaneseItem[] {
	const trimmed = query.toLowerCase().trim();
	const meaningQuery = normalizeMeaningAnswer(query);
	if (!trimmed) return items;
	return items.filter((item) => {
		if (item.type === "kanji") {
			const meanings = getLocalizedMeanings(item, language) ?? [];
			return (
				item.kanji.includes(trimmed) ||
				meanings.some((meaning) =>
					normalizeMeaningAnswer(meaning).includes(meaningQuery),
				) ||
				[...item.onReadings, ...item.kunReadings].some((reading) =>
					reading.includes(trimmed),
				) ||
				`n${item.jlptLevel}` === trimmed
			);
		}
		return (
			promptText(item).includes(trimmed) ||
			readingAnswers(item.romaji, language).some((reading) =>
				reading.toLowerCase().includes(trimmed),
			)
		);
	});
}

/**
 * The reference page: kana as tables, kanji as a list that grows 120 at a time, a search field,
 * and a tap on a character copies it. The search is focused on open except on touch-first devices,
 * where that would open the keyboard. While searching, kana are listed plainly instead of as
 * tables.
 */
export default function TablePage() {
	const { language, t } = useLanguage();
	const [search, setSearch] = useState("");
	const [visibleKanji, setVisibleKanji] = useState(120);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const { toast, show } = useToast();
	const [sectionsRef, sectionsWidth] = useElementWidth<HTMLDivElement>();
	// Two consonant rows per line once they fit side by side; one per line otherwise.
	const kanaColumns = sectionsWidth >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;
	const [copyAll, setCopyAll] = usePreference(referenceCopyAll);
	const intro = useInfo();
	const copyInfo = useInfo();

	async function copyCharacter(character: string, item: JapaneseItem) {
		const copied = await copyText(
			copyTextFor(item, character, getLocalizedMeanings(item, language), copyAll),
		);
		if (copied && systemConfirmsCopy()) return;
		show(
			t(copied ? "reference.copied" : "reference.copyFailed", { character }),
			copied ? "success" : "error",
		);
	}
	// Ready to type with a keyboard; on touch screens that would pop up the on-screen keyboard
	// over the page, so the search waits for a tap there.
	useEffect(() => {
		if (!touchFirst()) searchInputRef.current?.focus();
	}, []);

	const filteredItems = useMemo(
		() => filterReferenceItems(allItems, search, language),
		[search, language],
	);

	const hiraganaItems = filteredItems.filter(
		(item): item is KanaItem => item.type === "hiragana",
	);
	const katakanaItems = filteredItems.filter(
		(item): item is KanaItem => item.type === "katakana",
	);
	const kanjiItems = filteredItems.filter((item) => item.type === "kanji");

	return (
		<div className="app-shell reference-shell">
			<Header mode="table" />
			<PageMain className="reference-main">
				<div className="reference-intro">
					<div>
						{" "}
						<p className="eyebrow">{t("reference.eyebrow")}</p>{" "}
						<div className="reference-title">
							{" "}
							<InfoButton
								label={t("settings.info.label", { title: t("reference.title") })}
								open={intro.open}
								panelId={intro.panelId}
								onToggle={intro.toggle}
								onClose={intro.close}
							/>{" "}
							<Headline>{t("reference.title")}</Headline>{" "}
						</div>{" "}
						<p>{t("reference.intro")}</p>{" "}
						<InfoPanel id={intro.panelId} open={intro.open}>
							{" "}
							<p>{t("reference.info")}</p>{" "}
						</InfoPanel>{" "}
					</div>
					<span className="result-count">
						{t(
							filteredItems.length === 1
								? "reference.count.one"
								: "reference.count.other",
							{
								count: filteredItems.length,
							},
						)}
					</span>
				</div>
				<div className="search-control">
					<Search aria-hidden="true" size={20} />
					<label htmlFor="character-search" className="sr-only">
						{t("reference.search.label")}
					</label>
					<input
						id="character-search"
						ref={searchInputRef}
						value={search}
						onChange={(event) => {
							setSearch(event.target.value);
							setVisibleKanji(120);
						}}
						placeholder={t("reference.search.placeholder")}
						spellCheck={false}
					/>
				</div>
				<div className="reference-option">
					<SettingSwitch
						checked={copyAll}
						onChange={setCopyAll}
						titleId="copy-all-title"
						descriptionId="copy-all-text"
					/>
					<div className="reference-option-copy">
						{" "}
						<div className="reference-option-head">
							{" "}
							<InfoButton
								label={t("settings.info.label", {
									title: t("reference.copyAll.title"),
								})}
								open={copyInfo.open}
								panelId={copyInfo.panelId}
								onToggle={copyInfo.toggle}
								onClose={copyInfo.close}
							/>{" "}
							<p id="copy-all-title" className="reference-option-title">
								{" "}
								{t("reference.copyAll.title")}{" "}
							</p>{" "}
						</div>{" "}
						<p id="copy-all-text" className="reference-option-text">
							{" "}
							{t("reference.copyAll.description")}{" "}
						</p>{" "}
						<InfoPanel id={copyInfo.panelId} open={copyInfo.open}>
							{" "}
							<p>{t("reference.copyAll.info")}</p>{" "}
						</InfoPanel>{" "}
					</div>
				</div>
				<div className="reference-sections" ref={sectionsRef}>
					<CharacterSection
						title={t("reference.section.hiragana")}
						items={hiraganaItems}
						table={search.trim() ? undefined : "hiragana"}
						columns={kanaColumns}
						onCopy={copyCharacter}
					/>
					<CharacterSection
						title={t("reference.section.katakana")}
						items={katakanaItems}
						table={search.trim() ? undefined : "katakana"}
						columns={kanaColumns}
						onCopy={copyCharacter}
					/>
					<CharacterSection
						title={t("reference.section.kanji")}
						items={kanjiItems.slice(0, visibleKanji)}
						onCopy={copyCharacter}
					/>
					{kanjiItems.length > visibleKanji && (
						<button
							type="button"
							className="load-kanji"
							onClick={() => setVisibleKanji((count) => count + 120)}
						>
							{t("reference.loadMore", {
								visible: visibleKanji,
								total: kanjiItems.length,
							})}
						</button>
					)}
					{filteredItems.length === 0 && (
						<p className="empty-results">{t("reference.empty", { query: search })}</p>
					)}
				</div>
				<AnimatedDetails className="data-sources" summary={t("reference.sources.summary")}>
					<p>{t("reference.sources.overview")}</p>
					<p>
						{t("reference.sources.dictionary.before")}{" "}
						<a
							href="https://www.edrdg.org/wiki/KANJIDIC_Project.html"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.kanjidic")}
						</a>{" "}
						{t("reference.sources.dictionary.after")}{" "}
						<a
							href="https://creativecommons.org/licenses/by-sa/4.0/"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.dictionary.license")}
						</a>
						; {t("reference.sources.dictionary.seeThe")}{" "}
						<a
							href="https://www.edrdg.org/edrdg/licence.html"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.dictionary.ack")}
						</a>
						. {t("reference.sources.dictionary.transforms")}{" "}
						<a
							href="https://www.tanos.co.uk/jlpt/"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.tanos")}
						</a>
						, {t("reference.sources.levels.via")}{" "}
						<a
							href="https://github.com/onlyskin/kanjiapi.dev"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.kanjiapi")}
						</a>
						. {t("reference.sources.levels.after")}{" "}
						<a
							href="https://github.com/Rodrigo-Matuz/kanatype/blob/main/docs/DATA_SOURCES.md"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.details")}
						</a>
						.
					</p>
					<p>
						{t("reference.sources.similar.before")}{" "}
						<a
							href="https://github.com/siikamiika/similar-kanji"
							target="_blank"
							rel="noopener noreferrer"
						>
							similar-kanji
						</a>{" "}
						{t("reference.sources.similar.after")}{" "}
						<a
							href="https://github.com/siikamiika/similar-kanji/blob/master/LICENSE"
							target="_blank"
							rel="noopener noreferrer"
						>
							{t("reference.sources.similar.license")}
						</a>
						.
					</p>
				</AnimatedDetails>
			</PageMain>
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
