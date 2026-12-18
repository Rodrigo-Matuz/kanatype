import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { addExampleTexts } from "@/lib/textTyping/examples";
import type { TextLibrary } from "@/lib/textTyping/library";

type Props = {
	library: TextLibrary;
	onChanged: () => void;
	notify: Notify;
	/** Show the short explanation above the button. */
	hint?: boolean;
	/** Only the button, so the caller can put it in a row with others. */
	bare?: boolean;
};

/** A button that adds the three example texts (hiragana only, katakana only, kanji and kana). */
export default function ExampleTexts({
	library,
	onChanged,
	notify,
	hint = true,
	bare = false,
}: Props) {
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
	const button = (
		<Button type="button" variant="default" disabled={busy} onClick={() => void add()}>
			<Sparkles aria-hidden="true" size={16} />
			{t("text.examples.button")}
		</Button>
	);
	if (bare) return button;
	return (
		<div className="text-examples">
			{hint && <p className="text-hint">{t("text.examples.hint")}</p>}
			<div className="text-actions">{button}</div>
		</div>
	);
}
