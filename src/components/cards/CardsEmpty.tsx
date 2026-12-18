import { Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { exampleCards } from "@/lib/cards/examples";
import { importCardText } from "@/lib/cards/importFile";
import type { CardLibrary } from "@/lib/cards/library";

type Props = {
	library: CardLibrary;
	onAddOwn: () => void;
	onChanged: () => void;
	notify: Notify;
};

/** What the Cards page shows before there is a card: a friendly nudge, with the examples first. */
export default function CardsEmpty({ library, onAddOwn, onChanged, notify }: Props) {
	const { t, language } = useLanguage();
	const [busy, setBusy] = useState(false);
	return (
		<section className="cards-empty" aria-labelledby="cards-empty-title">
			<h2 id="cards-empty-title">{t("cards.empty.title")}</h2>
			<p>{t("cards.empty.text")}</p>
			<div className="text-actions">
				<Button
					type="button"
					variant="default"
					disabled={busy}
					onClick={() => {
						setBusy(true);
						void importCardText(library, "examples", exampleCards(language).text)
							.then((item) => {
								notify(t("cards.import.examplesAdded", { count: item.added }));
								onChanged();
							})
							.finally(() => setBusy(false));
					}}
				>
					<Sparkles aria-hidden="true" size={16} />
					{t("cards.empty.examples")}
				</Button>
				<Button type="button" variant="outline" onClick={onAddOwn}>
					<Plus aria-hidden="true" size={16} />
					{t("cards.empty.add")}
				</Button>
			</div>
		</section>
	);
}
