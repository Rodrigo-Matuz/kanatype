import { CharacterCard } from "@/components/CharacterCard";
import { SectionHeader } from "@/components/SectionHeader";
import type { JapaneseItem } from "@/types";

type Props = {
	/** Section title (e.g. "Hiragana", "Katakana", "Kanji") */
	title: string;
	/** Array of items to display in this section */
	items: JapaneseItem[];
	/** Called with the glyph when a card is clicked or tapped */
	onCopy?: (character: string) => void;
};

/**
 * CharacterSection
 *
 * Renders a grouped section of Japanese characters (Hiragana, Katakana, or Kanji).
 * Used on the TablePage to separate different character types.
 *
 * - Skips rendering if no items are provided
 * - Uses responsive grid layout
 * - Generates stable React keys for each card
 */
export function CharacterSection({ title, items, onCopy }: Props) {
	if (items.length === 0) return null;

	return (
		<section>
			<SectionHeader title={title} />

			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
				{items.map((item) => {
					// Generate stable unique keys to help React reconciliation
					const uniqueKey =
						item.type === "kanji"
							? `${item.type}-${item.kanji}`
							: `${item.type}-${item.kana}`;

					return <CharacterCard key={uniqueKey} item={item} onCopy={onCopy} />;
				})}
			</div>
		</section>
	);
}
