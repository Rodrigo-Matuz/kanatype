import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { renderKeys } from "@/components/ui/keys";
import { type Language, resolveLanguage, type TranslationKey, translate } from "./translation";

type Values = Record<string, string | number>;
type LanguageContextValue = {
	language: Language;
	setLanguage: (language: Language) => void;
	t: (key: TranslationKey, values?: Values) => string;
	/** Like `t`, for sentences that name keys: each `[[Key]]` becomes a key cap. */
	tr: (key: TranslationKey, values?: Values) => ReactNode;
};

const LanguageContext = createContext<LanguageContextValue>({
	language: "en",
	setLanguage: () => {},
	t: (key, values) => translate("en", key, values),
	tr: (key, values) => renderKeys(translate("en", key, values)),
});

function savedLanguage(): Language {
	try {
		return resolveLanguage(localStorage.getItem("kanatype-language"));
	} catch {
		return "en";
	}
}

export function LanguageProvider({
	children,
	initialLanguage,
}: {
	children: React.ReactNode;
	initialLanguage?: Language;
}) {
	const [language, setLanguage] = useState<Language>(() => initialLanguage ?? savedLanguage());
	const t = useCallback(
		(key: TranslationKey, values?: Values) => translate(language, key, values),
		[language],
	);

	const tr = useCallback(
		(key: TranslationKey, values?: Values) => renderKeys(translate(language, key, values)),
		[language],
	);

	useEffect(() => {
		document.documentElement.lang = language;
		try {
			localStorage.setItem("kanatype-language", language);
		} catch {
			/* Storage may be disabled. */
		}
	}, [language]);

	return (
		<LanguageContext.Provider value={{ language, setLanguage, t, tr }}>
			{children}
		</LanguageContext.Provider>
	);
}

export function useLanguage(): LanguageContextValue {
	return useContext(LanguageContext);
}
