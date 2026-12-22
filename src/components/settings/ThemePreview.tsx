import {
	ArrowLeft,
	ArrowRight,
	Brain,
	Eye,
	Pencil,
	Presentation,
	SkipForward,
	Square,
} from "lucide-react";
import { type CSSProperties, useState } from "react";
import BrandGlyph from "@/components/layout/BrandGlyph";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Appearance, appearanceVars, type Mode } from "@/lib/appearance/theme";

const PAGES = ["practice", "cards", "text"] as const;
type Page = (typeof PAGES)[number];

/** A few lines of the katakana example text, for the typing page. */
const PASSAGE = [
	"カフェ・メニュー",
	"コーヒー、カフェラテ、ココア、",
	"サンドイッチ、ハンバーガー、",
	"チーズケーキ、アイスクリーム",
];

/**
 * A small app painted with one mode's colours, so background, card, text and accent can be told
 * apart before they are lived with, also for the mode that is not on screen. Its tabs switch
 * between small copies of the practice page, a card being revised and a text being typed; nothing
 * else in it does anything.
 */
export default function ThemePreview({ appearance, mode }: { appearance: Appearance; mode: Mode }) {
	const { t, tr } = useLanguage();
	const hints = useKeyboardHints();
	const [page, setPage] = useState<Page>("practice");
	const pages: Record<Page, React.ReactNode> = {
		practice: (
			<>
				<p className="preview-title">{t("practice.title")}</p>
				<p className="preview-muted">{t("settings.appearance.preview.body")}</p>
				<div className="preview-cards">
					<div className="preview-card">
						<span className="preview-eyebrow">{t("app.scripts.hiragana")}</span>
						<span className="preview-kana" lang="ja">
							あ
						</span>
						<span className="preview-muted">a</span>
					</div>
					<div className="preview-card">
						<strong>{t("settings.appearance.preview.cardTitle")}</strong>
						<span className="preview-muted">
							{t("settings.appearance.preview.cardText")}
						</span>
					</div>
				</div>
				<div className="preview-split">
					<strong>{t("answer.label")}</strong>
					<span className="preview-muted">{t("answer.romaji")}</span>
				</div>
				<span className="preview-input" />
				<div className="preview-actions">
					<span className="preview-primary">
						{t("answer.check")} <ArrowRight size={14} />
					</span>
					<span>
						<Eye size={14} /> {t("answer.hint")}
					</span>
					<span>
						<SkipForward size={14} /> {t("answer.skip")}
					</span>
				</div>
				{hints && <p className="preview-muted">{tr("answer.shortcuts")}</p>}
			</>
		),
		cards: (
			<>
				<div className="preview-actions preview-modes">
					<span className="preview-primary">
						<Brain size={14} /> {t("cards.mode.revise")}
					</span>
					<span>
						<Presentation size={14} /> {t("cards.mode.present")}
					</span>
					<span>
						<Pencil size={14} /> {t("cards.mode.edit")}
					</span>
				</div>
				<div className="preview-split">
					<span className="preview-muted">
						{t("cards.review.progress", { n: 1, total: 20 })}
					</span>
					<div className="preview-actions">
						<span>A−</span>
						<span>A+</span>
						<span>
							<Square size={12} /> {t("cards.review.stop")}
						</span>
					</div>
				</div>
				<div className="preview-flash" lang="ja">
					飲む
				</div>
				<strong>{t("cards.review.typeLabel")}</strong>
				<span className="preview-input" />
				<div className="preview-actions">
					<span className="preview-primary" data-off="">
						{t("cards.review.check")} <ArrowRight size={14} />
					</span>
					<span>
						<Eye size={14} /> {t("cards.review.hint")}
					</span>
					<span>
						<SkipForward size={14} /> {t("cards.review.skip")}
					</span>
				</div>
				{hints && <p className="preview-muted">{tr("cards.review.keys.typed")}</p>}
				<p className="preview-muted">
					{t("cards.review.historyOff")}{" "}
					<span className="preview-link">{t("cards.review.settings")}</span>
				</p>
			</>
		),
		text: (
			<>
				<div className="preview-split">
					<strong className="preview-heading">{t("text.examples.title.katakana")}</strong>
					<div className="preview-actions">
						<span>
							<ArrowLeft size={14} /> {t("text.challenge.back")}
						</span>
					</div>
				</div>
				<span className="preview-label">{t("text.challenge.length")}</span>
				<div className="preview-actions preview-joined">
					<span>{t("text.challenge.length.paragraph")}</span>
					<span className="preview-primary">{t("text.challenge.length.chars")}</span>
					<span>{t("text.challenge.length.whole")}</span>
				</div>
				<div className="preview-split">
					<span className="preview-check">{t("text.challenge.lineBreaks")}</span>
					<div className="preview-actions">
						<span>A−</span>
						<span>A+</span>
					</div>
				</div>
				<div className="preview-passage" lang="ja">
					{PASSAGE.map((line, index) => (
						<span key={line} data-first={index === 0 || undefined}>
							{line}↵
						</span>
					))}
				</div>
				<span className="preview-input preview-typing" />
				<p className="preview-muted">{tr("text.challenge.hint")}</p>
				<div className="preview-split">
					<span className="preview-muted">
						{t("text.challenge.progress", { typed: 0, total: 183 })}
					</span>
					<div className="preview-actions">
						<span>{t("text.challenge.restart")}</span>
						<span className="preview-primary" data-off="">
							{t("text.challenge.finish")}
						</span>
					</div>
				</div>
			</>
		),
	};

	return (
		<div
			className="theme-preview"
			data-mode={mode}
			style={appearanceVars(appearance)[mode] as CSSProperties}
		>
			<div className="preview-bar">
				<span className="preview-mark" aria-hidden="true">
					<BrandGlyph />
				</span>
				<strong aria-hidden="true">{t("app.brand.name")}</strong>
				<fieldset className="preview-nav">
					<legend className="sr-only">{t("settings.appearance.preview.pages")}</legend>
					{PAGES.map((name) => (
						<button
							key={name}
							type="button"
							aria-pressed={page === name}
							onClick={() => setPage(name)}
						>
							{t(`app.navigation.${name}`)}
						</button>
					))}
				</fieldset>
			</div>
			{/* All three lie on top of each other, so the box does not jump between tabs. */}
			<div className="preview-pages" aria-hidden="true">
				{PAGES.map((name) => (
					<div
						key={name}
						className="preview-body"
						data-page={name}
						data-shown={page === name || undefined}
					>
						{pages[name]}
					</div>
				))}
			</div>
		</div>
	);
}
