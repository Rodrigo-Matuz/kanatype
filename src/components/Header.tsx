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
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ResetProgressDialog from "@/components/ResetProgressDialog";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { useLanguage } from "@/i18n/LanguageProvider";
import { languageName, languages } from "@/i18n/translation";
import { measureHeader } from "@/lib/headerFit";
import { isDesktopApp } from "@/lib/platform";
import { attachWindowDrag } from "@/lib/windowDrag";
import type { ScriptType } from "@/types";

const scriptOptions: ScriptType[] = ["hiragana", "katakana", "kanji"];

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
	const nativeWindow = isDesktopApp() ? getCurrentWindow() : null;
	// When the one-row header would overflow, the secondary actions collapse into a menu
	// (data-compact). The full row's required width is measured while it is shown and kept,
	// so a wider window can bring it back; a language or page change measures again.
	const headerRef = useRef<HTMLElement>(null);
	const [compact, setCompact] = useState(false);
	const requiredWidth = useRef<number | null>(null);
	const [menuOpen, setMenuOpen] = useState(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the copy changes
	useLayoutEffect(() => {
		requiredWidth.current = null;
		setCompact(false);
	}, [language, props.mode]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a language change must re-measure even when compact stays false
	useLayoutEffect(() => {
		const header = headerRef.current;
		if (!header) return;
		let active = true;
		const update = () => {
			if (!active) return;
			if (!compact) requiredWidth.current = measureHeader(header, props.mode === "table");
			if (requiredWidth.current === null || requiredWidth.current <= 0) return;
			const next = header.clientWidth < requiredWidth.current;
			if (next !== compact) setCompact(next);
		};
		update();
		const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
		observer?.observe(header);
		// Web fonts can change the widths after the first measurement.
		void globalThis.document?.fonts?.ready.then(update);
		return () => {
			active = false;
			observer?.disconnect();
		};
	}, [compact, language, props.mode]);
	useEffect(() => {
		if (!compact) setMenuOpen(false);
	}, [compact]);
	// Desktop app: the whole header moves the window (hold and move); clicks still click.
	useEffect(() => {
		const header = headerRef.current;
		if (!header || !isDesktopApp()) return;
		return attachWindowDrag(header, getCurrentWindow());
	}, []);
	const menuArea = useRef<HTMLDivElement>(null);
	const menuToggle = useRef<HTMLButtonElement>(null);
	const [confirmReset, setConfirmReset] = useState(false);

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
		<header
			ref={headerRef}
			className="app-header"
			data-mode={props.mode}
			data-compact={compact ? "true" : undefined}
		>
			<div className="header-leading">
				{props.mode === "table" ? (
					// On the reference page the brand doubles as "back to practice".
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
						<span className="brand-mark" aria-hidden="true">
							カ
						</span>
						<div className="brand-copy">
							<strong>{t("app.brand.name")}</strong>
							<span>{t("app.brand.tagline")}</span>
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
										{code.split("-")[0].toUpperCase()}
									</span>
									<span className="language-full">{languageName(code)}</span>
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
					{props.mode === "practice" && props.onResetProgress && (
						<Button
							type="button"
							variant="outline"
							size="icon-sm"
							aria-label={t("app.progress.reset")}
							aria-haspopup="dialog"
							onClick={() => {
								setMenuOpen(false);
								setConfirmReset(true);
							}}
						>
							<RotateCcw aria-hidden="true" size={16} />
							<span className="header-menu-text" aria-hidden="true">
								{t("app.progress.reset")}
							</span>
						</Button>
					)}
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
			{confirmReset && (
				<ResetProgressDialog
					onCancel={() => setConfirmReset(false)}
					onConfirm={() => {
						setConfirmReset(false);
						props.mode === "practice" && props.onResetProgress?.();
					}}
				/>
			)}
		</header>
	);
}
