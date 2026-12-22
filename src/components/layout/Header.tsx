import { getCurrentWindow } from "@tauri-apps/api/window";
import {
	BookOpen,
	ChartColumn,
	FileText,
	Keyboard,
	Layers,
	Layers3,
	Maximize2,
	Menu,
	Minus,
	Moon,
	Settings,
	Sun,
	X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import BrandGlyph from "@/components/layout/BrandGlyph";
import { Dropdown } from "@/components/motion/Dropdown";
import { IconSwap } from "@/components/motion/IconSwap";
import { useThemeChange } from "@/components/motion/useThemeChange";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { usePreference, windowButtons as windowButtonsPreference } from "@/lib/core/preferences";
import { useShortcut } from "@/lib/core/shortcuts";
import { measureHeader } from "@/lib/layout/headerFit";
import { headerHidden } from "@/lib/layout/headerReveal";
import { capabilities } from "@/lib/platform/platform";
import { attachWindowDrag } from "@/lib/platform/windowDrag";
import type { ScriptType } from "@/types";

const scriptOptions: ScriptType[] = ["hiragana", "katakana", "kanji"];

/** The theme and menu icons are bare glyphs; their target is the 44px square App.css gives them. */
const HEADER_ICON = 24;

type Page = "practice" | "text" | "results" | "table" | "settings";

type HeaderProps =
	| {
			mode: "practice";
			activeScripts: ScriptType[];
			onToggle: (script: ScriptType) => void;
			onSelectAll: () => void;
	  }
	| { mode: "text" | "results" | "table" | "settings" | "notfound" | "cards" };

const pages = [
	{ page: "practice", path: "/", label: "app.navigation.practice", Icon: Keyboard },
	{ page: "text", path: "/text", label: "app.navigation.text", Icon: FileText },
	{ page: "cards", path: "/cards", label: "app.navigation.cards", Icon: Layers },
	{ page: "results", path: "/results", label: "app.navigation.results", Icon: ChartColumn },
	{ page: "table", path: "/table", label: "app.navigation.reference", Icon: BookOpen },
	{ page: "settings", path: "/settings", label: "app.navigation.settings", Icon: Settings },
] as const;

/**
 * One header for every page: the brand (a way back to practice on the other pages), the script
 * toggles or the page title, then the theme toggle and a menu with the other pages. The compact
 * (phone) header has no "All" button: its room goes to the theme toggle. Desktop app:
 * window buttons (unless hidden in settings), and the whole header moves the window.
 */
export default function Header(props: HeaderProps) {
	const { resolvedTheme } = useTheme();
	const changeTheme = useThemeChange();
	const { language, t } = useLanguage();
	const navigate = useNavigate();
	const isDark = resolvedTheme === "dark";
	const { windowControls } = capabilities();
	const nativeWindow = windowControls ? getCurrentWindow() : null;
	const [windowButtons] = usePreference(windowButtonsPreference);
	// When the one-row header would overflow, it compacts (data-compact): the brand keeps only
	// its mark and the script toggles shrink. The full row's required width is measured while it
	// is shown and kept, so a wider window can bring it back; a language or page change measures
	// again.
	const headerRef = useRef<HTMLElement>(null);
	const [compact, setCompact] = useState(false);
	// Still too wide when compact: in the desktop app (a narrow window with its window buttons) the
	// script toggles move to a row of their own; on a phone the header stays one row and tightens
	// instead (data-tight): no brand mark, less padding, labels that may shorten.
	const [crowded, setCrowded] = useState(false);
	const wrapped = crowded && windowControls;
	const tight = crowded && !windowControls;
	const requiredWidth = useRef<number | null>(null);
	const [menuOpen, setMenuOpen] = useState(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the copy changes
	useLayoutEffect(() => {
		requiredWidth.current = null;
		setCompact(false);
		setCrowded(false);
	}, [language, props.mode, windowButtons]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a language change must re-measure even when compact stays false
	useLayoutEffect(() => {
		const header = headerRef.current;
		if (!header) return;
		let active = true;
		const update = () => {
			if (!active) return;
			if (!compact) requiredWidth.current = measureHeader(header, props.mode !== "practice");
			if (requiredWidth.current === null || requiredWidth.current <= 0) return;
			const next = header.clientWidth < requiredWidth.current;
			if (next !== compact) setCompact(next);
			const scripts = header.querySelector<HTMLElement>(".script-switcher");
			if (!next || !scripts) {
				if (crowded) setCrowded(false);
				return;
			}
			// Do the toggles fit at their natural width on the first row? Asked of the layout that is
			// neither wrapped nor tight, which is put back at once. Transitions are off meanwhile: the
			// buttons' padding would otherwise still be mid-way.
			const states = ["data-wrap", "data-tight"] as const;
			const was = states.map((name) => header.getAttribute(name));
			header.setAttribute("data-measuring", "");
			for (const name of states) header.removeAttribute(name);
			const overflows = scripts.scrollWidth - scripts.clientWidth > 1;
			states.forEach((name, index) => {
				const value = was[index];
				if (value !== null) header.setAttribute(name, value);
			});
			header.removeAttribute("data-measuring");
			if (overflows !== crowded) setCrowded(overflows);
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
	}, [compact, crowded, language, props.mode, windowButtons]);
	// Desktop app: the header is fixed at the top (it holds the window buttons and is where the
	// window is moved from) and the page scrolls under it. The height is shared as --header-h: the
	// desktop's scrolling area starts below it, and elsewhere sticky things stay clear of it.
	useLayoutEffect(() => {
		const header = headerRef.current;
		if (!header) return;
		const root = header.ownerDocument.documentElement;
		const share = () => root.style.setProperty("--header-h", `${header.offsetHeight}px`);
		share();
		const observer = typeof ResizeObserver === "function" ? new ResizeObserver(share) : null;
		observer?.observe(header);
		return () => {
			observer?.disconnect();
			root.style.removeProperty("--header-h");
		};
	}, []);
	// Browser and phone: the header scrolls out of the way and comes back as soon as the reader
	// scrolls up. The desktop app's header never moves.
	useEffect(() => {
		const header = headerRef.current;
		const view = header?.ownerDocument.defaultView;
		if (!header || !view || windowControls) return;
		let from = view.scrollY;
		const onScroll = () => {
			const hidden = headerHidden(from, view.scrollY, header.offsetHeight);
			if (hidden === null) return;
			from = view.scrollY;
			header.toggleAttribute("data-hidden", hidden);
		};
		view.addEventListener("scroll", onScroll, { passive: true });
		return () => view.removeEventListener("scroll", onScroll);
	}, [windowControls]);
	// Desktop app: the whole header moves the window (hold and move); clicks still click.
	useEffect(() => {
		const header = headerRef.current;
		if (!header || !windowControls) return;
		return attachWindowDrag(header, getCurrentWindow());
	}, [windowControls]);
	const menuArea = useRef<HTMLDivElement>(null);
	const menuToggle = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!menuOpen) return;
		headerRef.current?.removeAttribute("data-hidden");
		function onPointerDown(event: PointerEvent) {
			if (!menuArea.current?.contains(event.target as Node)) setMenuOpen(false);
		}
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [menuOpen]);
	useShortcut(
		(event) => {
			if (event.key !== "Escape") return;
			setMenuOpen(false);
			menuToggle.current?.focus();
			return true;
		},
		{ layer: "menu" },
		menuOpen,
	);

	const brand = (
		<>
			<span className="brand-mark" aria-hidden="true">
				<BrandGlyph />
			</span>
			<span className="brand-copy">
				<strong>{t("app.brand.name")}</strong>
				<span className="tagline-full">{t("app.brand.tagline")}</span>
				<span className="tagline-short">{t("app.brand.taglineShort")}</span>
			</span>
		</>
	);

	return (
		<header
			ref={headerRef}
			className="app-header"
			data-mode={props.mode}
			// Every page but practice carries its name in the middle of the header.
			data-titled={props.mode !== "practice" || undefined}
			data-desktop={windowControls ? "true" : undefined}
			data-window-buttons={nativeWindow && windowButtons ? "true" : undefined}
			data-compact={compact ? "true" : undefined}
			data-wrap={wrapped ? "true" : undefined}
			data-tight={tight ? "true" : undefined}
		>
			<div className="header-leading">
				{props.mode === "practice" ? (
					<div className="brand-home">{brand}</div>
				) : (
					// On the other pages the brand doubles as "back to practice".
					<button
						type="button"
						className="brand-home"
						aria-label={t("app.brand.home")}
						onClick={() => navigate("/")}
					>
						{brand}
					</button>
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
						className="script-all"
						onClick={props.onSelectAll}
						aria-label={t("app.scripts.allLabel")}
					>
						<Layers3 aria-hidden="true" size={16} /> {t("app.scripts.all")}
					</Button>
				</fieldset>
			) : (
				<p className="header-section-label">
					{t(
						props.mode === "table"
							? "app.header.reference"
							: props.mode === "text"
								? "app.header.text"
								: props.mode === "results"
									? "app.header.results"
									: props.mode === "notfound"
										? "app.header.notFound"
										: props.mode === "cards"
											? "app.header.cards"
											: "app.header.settings",
					)}
				</p>
			)}

			<div className="header-trailing" ref={menuArea}>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="header-icon-button header-theme-toggle"
					onClick={() => changeTheme(isDark ? "light" : "dark")}
					aria-label={t(isDark ? "app.theme.light" : "app.theme.dark")}
				>
					<IconSwap which={isDark ? "sun" : "moon"}>
						{isDark ? (
							<Sun aria-hidden="true" size={HEADER_ICON} />
						) : (
							<Moon aria-hidden="true" size={HEADER_ICON} />
						)}
					</IconSwap>
				</Button>
				<Button
					ref={menuToggle}
					type="button"
					variant="ghost"
					size="icon-sm"
					className="header-icon-button header-menu-toggle"
					aria-expanded={menuOpen}
					aria-controls="header-menu"
					aria-label={t(menuOpen ? "app.menu.close" : "app.menu.open")}
					onClick={() => setMenuOpen((open) => !open)}
				>
					<IconSwap which={menuOpen ? "close" : "menu"}>
						{menuOpen ? (
							<X aria-hidden="true" size={HEADER_ICON} />
						) : (
							<Menu aria-hidden="true" size={HEADER_ICON} />
						)}
					</IconSwap>
				</Button>
				<Dropdown
					id="header-menu"
					open={menuOpen}
					className={menuOpen ? "header-actions is-open" : "header-actions"}
					label={t("app.navigation.label")}
				>
					{pages
						.filter(({ page }) => page !== (props.mode as Page))
						.map(({ path, label, Icon }) => (
							<Button
								key={path}
								type="button"
								variant="outline"
								size="sm"
								onClick={() => {
									setMenuOpen(false);
									navigate(path);
								}}
							>
								<Icon aria-hidden="true" size={16} />
								{t(label)}
							</Button>
						))}
				</Dropdown>
				{nativeWindow && windowButtons && (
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
