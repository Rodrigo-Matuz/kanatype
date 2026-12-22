import { Reveal } from "@/components/motion/Reveal";
import { SwitchThumb } from "@/components/motion/SwitchThumb";
import { InfoButton, InfoPanel, useInfo } from "@/components/ui/info";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { TranslationKey } from "@/i18n/translation";
import { currentMotionLevel, scrollBehaviorFor } from "@/lib/motion/level";

/** An entry of a page's side navigation: the id of a group and its title key. */
export type NavSection = { id: string; title: TranslationKey };

/** A navigation entry for the group `id`, named by the translation key `title`. */
export function section(id: string, title: TranslationKey): NavSection {
	return { id, title };
}

/** Scrolls to a group. A link with a hash would change the route (the app uses hash routing). */
export function jumpTo(id: string) {
	document
		.getElementById(id)
		?.scrollIntoView?.({ behavior: scrollBehaviorFor(currentMotionLevel()), block: "start" });
}

/**
 * The list of groups on the side of a wide settings-style page (hidden below 1000 px). Each entry
 * scrolls to its group.
 */
export function SectionNav({ sections }: { sections: readonly NavSection[] }) {
	const { t } = useLanguage();
	return (
		<nav className="settings-nav" aria-label={t("settings.nav.label")}>
			<ul>
				{sections.map((entry) => (
					<li key={entry.id}>
						<button type="button" onClick={() => jumpTo(entry.id)}>
							{t(entry.title)}
						</button>
					</li>
				))}
			</ul>
		</nav>
	);
}

/**
 * One setting: a title and a short description, with its control beside or below them. A setting
 * with more to say gets an (i) button at the start of the title line; it opens `info` under the
 * row. The short description is what the control is described by, so anything that says data is
 * stored or leaves the device belongs there and not in `info`. A row without `info` keeps the slot
 * empty so every title starts in the same column.
 */
export function Setting({
	title,
	description,
	info,
	children,
	titleId,
	descriptionId,
	nested,
	stacked,
	extra,
}: {
	title: string;
	description: React.ReactNode;
	/** The long explanation, shown when the (i) button is pressed. Leave out when there is none. */
	info?: React.ReactNode;
	children: React.ReactNode;
	titleId: string;
	descriptionId: string;
	/** A setting that only matters while the one above it is on. */
	nested?: boolean;
	/** The control is a block of its own (counts, a folder and its buttons) under the text, not beside it. */
	stacked?: boolean;
	/** More to do on this row (a button, a notice): under the text, so the control stays alone. */
	extra?: React.ReactNode;
}) {
	const { t } = useLanguage();
	const detail = useInfo();
	return (
		<section
			className="setting"
			data-nested={nested ? "" : undefined}
			data-stacked={stacked ? "" : undefined}
			aria-labelledby={titleId}
		>
			<div className="setting-copy">
				<span className="setting-info-slot">
					{info && (
						<InfoButton
							label={t("settings.info.label", { title })}
							open={detail.open}
							panelId={detail.panelId}
							onToggle={detail.toggle}
							onClose={detail.close}
						/>
					)}
				</span>
				<h3 id={titleId}>{title}</h3>
				<div id={descriptionId} className="setting-description">
					{description}
				</div>
				{extra && <div className="setting-extra">{extra}</div>}
				{info && (
					<InfoPanel id={detail.panelId} open={detail.open}>
						{info}
					</InfoPanel>
				)}
			</div>
			<div className="setting-control">{children}</div>
		</section>
	);
}

/** A titled group of settings. Its heading numbers itself (see `.settings-group-block`). */
export function Group({
	id,
	title,
	description,
	children,
}: {
	id: string;
	title: string;
	description: string;
	children: React.ReactNode;
}) {
	return (
		<Reveal
			as="section"
			inView
			id={id}
			className="settings-group-block"
			aria-labelledby={`${id}-heading`}
		>
			<header className="settings-group-head">
				<h2 id={`${id}-heading`}>{title}</h2>
				<p>{description}</p>
			</header>
			<div className="settings-list">{children}</div>
		</Reveal>
	);
}

/**
 * An on/off switch for a setting row. The row's title names it (`titleId`), or `label` does when
 * the row has no title element of its own; the description is always wired by `descriptionId`.
 */
export function SettingSwitch({
	checked,
	onChange,
	titleId,
	label,
	descriptionId,
}: {
	checked: boolean;
	onChange: (value: boolean) => void;
	descriptionId: string;
} & ({ titleId: string; label?: never } | { label: string; titleId?: never })) {
	const { t } = useLanguage();
	return (
		<button
			type="button"
			role="switch"
			className="setting-switch"
			aria-checked={checked}
			aria-labelledby={titleId}
			aria-label={label}
			aria-describedby={descriptionId}
			onClick={() => onChange(!checked)}
		>
			<span className="setting-switch-track" aria-hidden="true">
				<SwitchThumb checked={checked} />
			</span>
			<span aria-hidden="true">{t(checked ? "settings.on" : "settings.off")}</span>
		</button>
	);
}
