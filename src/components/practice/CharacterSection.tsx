import { SectionHeader } from "@/components/layout/SectionHeader";
import { CharacterCard } from "@/components/practice/CharacterCard";
import { promptText } from "@/lib/practice/prompt";
import { type KanaCell, kanaLines } from "@/lib/reference/kanaLayout";
import type { JapaneseItem, KanaItem } from "@/types";

type Props = {
	/** Section title (e.g. "Hiragana", "Katakana", "Kanji") */
	title: string;
	/** Array of items to display in this section */
	items: JapaneseItem[];
	/** Called with the glyph when a card is clicked or tapped */
	onCopy?: (character: string, item: JapaneseItem) => void;
	/** Lay a full kana set out as the table (one consonant per line, with empty cells). */
	table?: "hiragana" | "katakana";
	/** With a table: how many consonant rows sit side by side on a line (2 when there is room). */
	columns?: 1 | 2;
};

/**
 * CharacterSection
 *
 * Renders a grouped section of Japanese characters (Hiragana, Katakana, or Kanji).
 * Used on the TablePage to separate different character types.
 *
 * - Skips rendering if no items are provided
 * - Compact tiles: as many columns as fit (5 on a phone, more on wider screens)
 * - Generates stable React keys for each card
 */
/** A row's identity: its first character (rows never share one). */
function rowKey(row: KanaCell[]): string {
	const first = row.find(Boolean);
	return first ? promptText(first) : "empty";
}

export function CharacterSection({ title, items, onCopy, table, columns = 1 }: Props) {
	if (items.length === 0) return null;

	if (table) {
		const lines = kanaLines(items as KanaItem[], table, columns);
		return (
			<section>
				<SectionHeader title={title} />
				<div className="kana-grid" data-columns={columns}>
					{lines.map((line) => (
						<div className="kana-line" key={`${table}-${line.map(rowKey).join("|")}`}>
							{line.map((row) => (
								<div className="kana-row" key={rowKey(row)}>
									{row.map((cell, column) =>
										cell ? (
											<CharacterCard
												key={`${table}-${promptText(cell)}`}
												item={cell}
												onCopy={onCopy}
											/>
										) : (
											<span
												// biome-ignore lint/suspicious/noArrayIndexKey: empty cells have no identity
												key={`gap-${column}`}
												className="character-gap"
												aria-hidden="true"
											/>
										),
									)}
								</div>
							))}
						</div>
					))}
				</div>
			</section>
		);
	}

	return (
		<section>
			<SectionHeader title={title} />

			<div
				className={
					items[0].type === "kanji" ? "character-grid kanji-grid" : "character-grid"
				}
			>
				{items.map((item) => {
					// Generate stable unique keys to help React reconciliation
					const uniqueKey = `${item.type}-${promptText(item)}`;

					return <CharacterCard key={uniqueKey} item={item} onCopy={onCopy} />;
				})}
			</div>
		</section>
	);
}
