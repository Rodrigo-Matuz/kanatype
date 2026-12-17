import { useLanguage } from "@/i18n/LanguageProvider";

/** One setting: a title and a short description, with its control beside or below them. */
export function Setting({
	title,
	description,
	children,
	titleId,
	descriptionId,
	nested,
}: {
	title: string;
	description: React.ReactNode;
	children: React.ReactNode;
	titleId: string;
	descriptionId: string;
	/** A setting that only matters while the one above it is on. */
	nested?: boolean;
}) {
	return (
		<section
			className="setting"
			data-nested={nested ? "" : undefined}
			aria-labelledby={titleId}
		>
			<div className="setting-copy">
				<h3 id={titleId}>{title}</h3>
				<div id={descriptionId} className="setting-description">
					{description}
				</div>
			</div>
			<div className="setting-control">{children}</div>
		</section>
	);
}

/**
 * The long part of a setting's description, folded away behind "Details". The first line of the
 * description says what the setting does; this holds the how and the fine print.
 */
export function SettingDetails({
	summary,
	children,
}: {
	summary: string;
	children: React.ReactNode;
}) {
	return (
		<details className="setting-details">
			<summary>{summary}</summary>
			<div className="setting-details-body">{children}</div>
		</details>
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
		<section id={id} className="settings-group-block" aria-labelledby={`${id}-heading`}>
			<header className="settings-group-head">
				<h2 id={`${id}-heading`}>{title}</h2>
				<p>{description}</p>
			</header>
			<div className="settings-list">{children}</div>
		</section>
	);
}

/** An on/off switch for a setting row; the row's title and description name it. */
export function SettingSwitch({
	checked,
	onChange,
	titleId,
	descriptionId,
}: {
	checked: boolean;
	onChange: (value: boolean) => void;
	titleId: string;
	descriptionId: string;
}) {
	const { t } = useLanguage();
	return (
		<button
			type="button"
			role="switch"
			className="setting-switch"
			aria-checked={checked}
			aria-labelledby={titleId}
			aria-describedby={descriptionId}
			onClick={() => onChange(!checked)}
		>
			<span className="setting-switch-track" aria-hidden="true">
				<span className="setting-switch-thumb" />
			</span>
			<span aria-hidden="true">{t(checked ? "settings.on" : "settings.off")}</span>
		</button>
	);
}
