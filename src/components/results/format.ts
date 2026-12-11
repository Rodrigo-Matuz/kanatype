import { useMemo } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";

/** Numbers, percentages, durations and days in the app's language. */
export function useFormat() {
	const { language } = useLanguage();
	return useMemo(() => {
		const plain = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
		const one = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
		const date = new Intl.DateTimeFormat(language, { dateStyle: "medium" });
		const weekday = new Intl.DateTimeFormat(language, { weekday: "short" });
		const asDate = (day: string) => {
			const [year, month, dayOfMonth] = day.split("-").map(Number);
			return new Date(year, month - 1, dayOfMonth);
		};
		return {
			number: (value: number) => plain.format(value),
			decimal: (value: number) => one.format(value),
			/** 0.734 becomes "73"; the percent sign is part of the sentence it goes into. */
			percent: (ratio: number) => plain.format(Math.round(ratio * 100)),
			/** 3725000 ms becomes "1 h 2 min"; under a minute, seconds. */
			duration: (ms: number) => {
				const seconds = Math.round(ms / 1000);
				if (seconds < 60) return `${plain.format(seconds)} s`;
				const minutes = Math.round(seconds / 60);
				if (minutes < 60) return `${plain.format(minutes)} min`;
				const hours = Math.floor(minutes / 60);
				const rest = minutes % 60;
				return rest === 0
					? `${plain.format(hours)} h`
					: `${plain.format(hours)} h ${plain.format(rest)} min`;
			},
			date: (day: string) => date.format(asDate(day)),
			/** Short weekday name for a Monday-first index (0 = Monday). */
			weekday: (index: number) => weekday.format(new Date(2024, 0, 1 + index)),
		};
	}, [language]);
}
