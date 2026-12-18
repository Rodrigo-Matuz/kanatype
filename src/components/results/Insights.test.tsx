import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import type { Insight } from "@/lib/results/insights";
import Insights from "./Insights";

const render = (items: readonly Insight[], language: "en" | "pt-BR" = "en") =>
	renderToStaticMarkup(
		<LanguageProvider initialLanguage={language}>
			<Insights items={items} />
		</LanguageProvider>,
	);
const sentences = (html: string) => [...html.matchAll(/<li>(.*?)<\/li>/g)].map((match) => match[1]);

// One of each kind, and both directions where there are two wordings.
const EVERY_KIND: [Insight, string, string][] = [
	[
		{ kind: "confusion", promptKey: "hiragana:め", answer: "nu", count: 4 },
		"For め you often answered “nu” (4 times).",
		"Para め você respondeu várias vezes “nu” (4 vezes).",
	],
	[
		{ kind: "row", row: "ま", rowAccuracy: 0.5, restAccuracy: 0.9 },
		"The ま row is harder for you: 50% right at the first try, against 90% for the other kana.",
		"A linha ま é mais difícil para você: 50% certas de primeira, contra 90% nos outros kana.",
	],
	[
		{ kind: "improved", promptKey: "katakana:ソ", before: 0.4, after: 0.9 },
		"You are getting ソ right more often: 40% before, 90% now.",
		"Você está acertando ソ mais vezes: 40% antes, 90% agora.",
	],
	[
		{ kind: "accuracy", direction: "up", before: 0.7, after: 0.85 },
		"Compared with the period before, your accuracy rose from 70% to 85%.",
		"Em comparação com o período anterior, sua precisão subiu de 70% para 85%.",
	],
	[
		{ kind: "accuracy", direction: "down", before: 0.85, after: 0.7 },
		"Compared with the period before, your accuracy fell from 85% to 70%.",
		"Em comparação com o período anterior, sua precisão caiu de 85% para 70%.",
	],
	[
		{ kind: "speed", direction: "faster", beforeMs: 3000, afterMs: 2000 },
		"You are answering faster: 3 s on average before, 2 s now.",
		"Você está respondendo mais rápido: 3 s em média antes, 2 s agora.",
	],
	[
		{ kind: "speed", direction: "slower", beforeMs: 2000, afterMs: 3500 },
		"Your answers are slower: 2 s on average before, 3.5 s now.",
		"Suas respostas estão mais lentas: 2 s em média antes, 3,5 s agora.",
	],
	[
		{ kind: "typingSpeed", direction: "faster", before: 100, after: 120.5 },
		"You are typing faster: 100 characters per minute on average before, 120.5 now.",
		"Você está digitando mais rápido: 100 caracteres por minuto em média antes, 120,5 agora.",
	],
	[
		{ kind: "typingSpeed", direction: "slower", before: 120.5, after: 100 },
		"You are typing slower: 120.5 characters per minute on average before, 100 now.",
		"Você está digitando mais devagar: 120,5 caracteres por minuto em média antes, 100 agora.",
	],
	[
		{ kind: "typingAccuracy", direction: "up", before: 0.9, after: 0.95 },
		"Compared with the period before, your typing accuracy rose from 90% to 95%.",
		"Em comparação com o período anterior, sua precisão de digitação subiu de 90% para 95%.",
	],
	[
		{ kind: "typingAccuracy", direction: "down", before: 0.95, after: 0.9 },
		"Compared with the period before, your typing accuracy fell from 95% to 90%.",
		"Em comparação com o período anterior, sua precisão de digitação caiu de 95% para 90%.",
	],
	[
		{ kind: "typingMiss", grapheme: "か", runs: 3, of: 5 },
		"You often get か wrong the first time: in 3 of your 5 runs.",
		"Você costuma errar か na primeira vez: em 3 das suas 5 tentativas.",
	],
	[
		{ kind: "cardScore", direction: "up", before: 0.5, after: 0.7 },
		"Your card scores rose: 50% on average before, 70% now.",
		"As notas dos seus cartões subiram: 50% em média antes, 70% agora.",
	],
	[
		{ kind: "cardScore", direction: "down", before: 0.7, after: 0.5 },
		"Your card scores fell: 70% on average before, 50% now.",
		"As notas dos seus cartões caíram: 70% em média antes, 50% agora.",
	],
	[
		{ kind: "cardImproved", front: "犬", before: 0.3, after: 0.8 },
		"You know the card “犬” better now: 30% before, 80% now.",
		"Você sabe melhor o cartão “犬” agora: 30% antes, 80% agora.",
	],
	[
		{ kind: "cardSlipping", front: "猫", before: 0.8, after: 0.3 },
		"The card “猫” is slipping: 80% before, 30% now.",
		"O cartão “猫” está escorregando: 80% antes, 30% agora.",
	],
];

test("every kind of remark is worded from its own numbers, in English and in Portuguese", () => {
	const items = EVERY_KIND.map(([item]) => item);
	expect(sentences(render(items))).toEqual(EVERY_KIND.map(([, english]) => english));
	expect(sentences(render(items, "pt-BR"))).toEqual(
		EVERY_KIND.map(([, , portuguese]) => portuguese),
	);
});

test("with nothing to say the page says so instead of showing an empty list", () => {
	const html = render([]);
	expect(html).toContain("No clear patterns yet.");
	expect(html).not.toContain("<ul");
});
