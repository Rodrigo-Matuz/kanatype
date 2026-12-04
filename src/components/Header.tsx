import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
	ArrowLeft,
	BookOpen,
	Layers3,
	Maximize2,
	Menu,
	Minus,
	Moon,
	RotateCcw,
	Sun,
	X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { Language } from "@/i18n/translation";
import type { ScriptType } from "@/types";

const scriptOptions: ScriptType[] = ["hiragana", "katakana", "kanji"];
const languages: Language[] = ["en", "pt-BR"];

type HeaderProps =
	| {
			mode: "practice";
			activeScripts: ScriptType[];
			onToggle: (script: ScriptType) => void;
			onSelectAll: () => void;
			onNavigate: () => void;
			/** Clears the hidden adaptive-practice progress (after an inline confirmation). */
			onResetProgress?: () => void;
	  }
	| { mode: "table"; onNavigate: () => void };

export default function Header(props: HeaderProps) {
	const { resolvedTheme, setTheme } = useTheme();
	const { language, setLanguage, t } = useLanguage();
	const isDark = resolvedTheme === "dark";
	const nativeWindow = isTauri() ? getCurrentWindow() : null;
	// Below the mobile breakpoint the secondary actions collapse into this menu (CSS only:
	// on wider screens the same nav renders inline and the toggle is hidden).
	const [menuOpen, setMenuOpen] = useState(false);
	const menuArea = useRef<HTMLDivElement>(null);
	const menuToggle = useRef<HTMLButtonElement>(null);
	// Inline confirmation: native confirm() dialogs are unreliable in mobile webviews.
	const [confirmReset, setConfirmReset] = useState(false);
	useEffect(() => {
		if (!menuOpen) setConfirmReset(false);
	}, [menuOpen]);

	useEffect(() => {
		if (!menuOpen) return;
		function onPointerDown(event: PointerEvent) {
			if (!menuArea.current?.contains(event.target as Node)) setMenuOpen(false);
		}
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			setMenuOpen(false);
			menuToggle.current?.focus();
		}
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [menuOpen]);

	return (
		<header className="app-header" data-mode={props.mode}>
			<div
				className={nativeWindow ? "header-leading draggable" : "header-leading"}
				data-tauri-drag-region
			>
				{props.mode === "table" ? (
					// On the reference page the brand doubles as "back to practice". It is not a
					// drag region: Tauri would start a window drag on mousedown and eat the click.
					<button
						type="button"
						className="brand-home"
						aria-label={t("app.brand.home")}
						onClick={() => {
							setMenuOpen(false);
							props.onNavigate();
						}}
					>
						<span className="brand-mark" aria-hidden="true">
							カ
						</span>
						<span className="brand-copy">
							<strong>{t("app.brand.name")}</strong>
							<span>{t("app.brand.tagline")}</span>
						</span>
					</button>
				) : (
					<>
						<span className="brand-mark" aria-hidden="true" data-tauri-drag-region>
							カ
						</span>
						<div className="brand-copy" data-tauri-drag-region>
							<strong data-tauri-drag-region>{t("app.brand.name")}</strong>
							<span data-tauri-drag-region>{t("app.brand.tagline")}</span>
						</div>
					</>
				)}
			</div>

			{props.mode === "practice" ? (
				<fieldset className="script-switcher">
					<legend className="sr-only">{t("app.scripts.legend")}</legend>
					{scriptOptions.map((key) => (
						<Button
							key={key}
							type="button"
							variant={props.activeScripts.includes(key) ? "default" : "outline"}
							aria-pressed={props.activeScripts.includes(key)}
							onClick={() => props.onToggle(key)}
							size="sm"
						>
							{t(`app.scripts.${key}`)}
						</Button>
					))}
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={props.onSelectAll}
						aria-label={t("app.scripts.allLabel")}
					>
						<Layers3 aria-hidden="true" size={16} />{" "}
						<span className="script-all-text">{t("app.scripts.all")}</span>
					</Button>
				</fieldset>
			) : (
				<p className="header-section-label">{t("app.header.reference")}</p>
			)}

			<div className="header-trailing" ref={menuArea}>
				<Button
					ref={menuToggle}
					type="button"
					variant="outline"
					size="icon-sm"
					className="header-menu-toggle"
					aria-expanded={menuOpen}
					aria-controls="header-menu"
					aria-label={t(menuOpen ? "app.menu.close" : "app.menu.open")}
					onClick={() => setMenuOpen((open) => !open)}
				>
					{menuOpen ? (
						<X aria-hidden="true" size={18} />
					) : (
						<Menu aria-hidden="true" size={18} />
					)}
				</Button>
				<nav
					id="header-menu"
					className={menuOpen ? "header-actions is-open" : "header-actions"}
					aria-label={t("app.navigation.label")}
				>
					<SegmentedControl
						className="language-switch"
						legend={t("app.language.label")}
						legendClassName="sr-only header-menu-label"
						value={language}
						onChange={setLanguage}
						options={languages.map((code) => ({
							value: code,
							lang: code,
							// Compact code inline on desktop; the full name is the accessible
							// name everywhere and the visible label in the mobile menu.
							label: (
								<>
									<span className="language-short" aria-hidden="true">
										{code === "en" ? "EN" : "PT"}
									</span>
									<span className="language-full">
										{t(`app.language.${code}`)}
									</span>
								</>
							),
						}))}
					/>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							setMenuOpen(false);
							props.onNavigate();
						}}
					>
						{props.mode === "table" ? (
							<ArrowLeft aria-hidden="true" size={16} />
						) : (
							<BookOpen aria-hidden="true" size={16} />
						)}
						{props.mode === "table"
							? t("app.navigation.practice")
							: t("app.navigation.reference")}
					</Button>
					<Button
						type="button"
						variant="outline"
						size="icon-sm"
						onClick={() => setTheme(isDark ? "light" : "dark")}
						aria-label={t(isDark ? "app.theme.light" : "app.theme.dark")}
					>
						{isDark ? (
							<Sun aria-hidden="true" size={18} />
						) : (
							<Moon aria-hidden="true" size={18} />
						)}
						<span className="header-menu-text" aria-hidden="true">
							{t(isDark ? "app.theme.light" : "app.theme.dark")}
						</span>
					</Button>
					{props.mode === "practice" &&
						props.onResetProgress &&
						(confirmReset ? (
							<fieldset className="reset-confirm">
								<legend className="sr-only header-menu-label">
									{t("app.progress.confirm")}
								</legend>
								<Button
									type="button"
									variant="default"
									size="sm"
									onClick={() => {
										setConfirmReset(false);
										setMenuOpen(false);
										props.onResetProgress?.();
									}}
								>
									<RotateCcw aria-hidden="true" size={16} />
									{t("app.progress.confirmButton")}
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setConfirmReset(false)}
								>
									{t("app.progress.cancel")}
								</Button>
							</fieldset>
						) : (
							<Button
								type="button"
								variant="outline"
								size="icon-sm"
								aria-label={t("app.progress.reset")}
								onClick={() => setConfirmReset(true)}
							>
								<RotateCcw aria-hidden="true" size={16} />
								<span className="header-menu-text" aria-hidden="true">
									{t("app.progress.reset")}
								</span>
							</Button>
						))}
				</nav>
				{nativeWindow && (
					<fieldset className="window-controls">
						<legend className="sr-only">{t("app.window.legend")}</legend>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t("app.window.minimize")}
							onClick={() => void nativeWindow.minimize()}
						>
							<Minus aria-hidden="true" size={16} />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t("app.window.maximize")}
							onClick={() => void nativeWindow.toggleMaximize()}
						>
							<Maximize2 aria-hidden="true" size={16} />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t("app.window.close")}
							onClick={() => void nativeWindow.close()}
						>
							<X aria-hidden="true" size={16} />
						</Button>
					</fieldset>
				)}
			</div>
		</header>
	);
}
