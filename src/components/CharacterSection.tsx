import { CharacterCard } from "@/components/CharacterCard";
import { SectionHeader } from "@/components/SectionHeader";
import { promptText } from "@/lib/prompt";
import { kanaRows } from "@/lib/reference/kanaLayout";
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
export function CharacterSection({ title, items, onCopy, table }: Props) {
	if (items.length === 0) return null;

	if (table) {
		const rows = kanaRows(items as KanaItem[], table);
		return (
			<section>
				<SectionHeader title={title} />
				<div className="character-grid kana-grid">
					{rows.flatMap((row, rowIndex) =>
						row.map((cell, column) =>
							cell ? (
								<CharacterCard
									key={`${table}-${promptText(cell)}`}
									item={cell}
									onCopy={onCopy}
								/>
							) : (
								<span
									// biome-ignore lint/suspicious/noArrayIndexKey: empty cells have no identity
									key={`gap-${rowIndex}-${column}`}
									className="character-gap"
									aria-hidden="true"
								/>
							),
						),
					)}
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
