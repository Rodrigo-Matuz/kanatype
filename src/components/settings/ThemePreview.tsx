import type { CSSProperties } from "react";
import BrandGlyph from "@/components/layout/BrandGlyph";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Appearance, type Mode, previewVars } from "@/lib/appearance/theme";

/**
 * A small page painted with one mode's colours, so background, card, text and accent can be told
 * apart before they are lived with, also for the mode that is not on screen. A picture only.
 */
export default function ThemePreview({ appearance, mode }: { appearance: Appearance; mode: Mode }) {
	const { t } = useLanguage();
	return (
		<div
			className="theme-preview"
			aria-hidden="true"
			data-mode={mode}
			style={previewVars(appearance, mode) as CSSProperties}
		>
			<div className="preview-bar">
				<span className="preview-mark">
					<BrandGlyph />
				</span>
				<strong>{t("app.brand.name")}</strong>
				<span className="preview-nav">
					<span data-on="">{t("app.navigation.practice")}</span>
					<span>{t("app.navigation.cards")}</span>
					<span>{t("app.navigation.text")}</span>
				</span>
			</div>
			<div className="preview-body">
				<p className="preview-title">{t("practice.title")}</p>
				<p className="preview-muted">{t("settings.appearance.preview.body")}</p>
				<div className="preview-actions">
					<span className="preview-primary">
						{t("settings.appearance.preview.primary")}
					</span>
					<span className="preview-secondary">{t("app.navigation.reference")}</span>
				</div>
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
			</div>
		</div>
	);
}
