import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { addExampleTexts } from "@/lib/textTyping/examples";
import type { TextLibrary } from "@/lib/textTyping/library";

type Props = {
	library: TextLibrary;
	onChanged: () => void;
	notify: (message: string, tone?: "success" | "error") => void;
	/** Show the short explanation above the button. */
	hint?: boolean;
};

/** A button that adds the three example texts (hiragana only, katakana only, kanji and kana). */
export default function ExampleTexts({ library, onChanged, notify, hint = true }: Props) {
	const { t } = useLanguage();
	const [busy, setBusy] = useState(false);
	const add = async () => {
		setBusy(true);
		try {
			const result = await addExampleTexts(library, (id) => t(`text.examples.title.${id}`));
			if (result.added > 0) notify(t("text.examples.added", { count: result.added }));
			else if (result.failed > 0) notify(t("text.add.full"), "error");
			else notify(t("text.examples.have"));
			onChanged();
		} finally {
			setBusy(false);
		}
	};
	return (
		<div className="text-examples">
			{hint && <p className="text-hint">{t("text.examples.hint")}</p>}
			<div className="text-actions">
				<Button type="button" variant="default" disabled={busy} onClick={() => void add()}>
					{t("text.examples.button")}
				</Button>
			</div>
		</div>
	);
}
