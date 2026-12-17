import { Info } from "lucide-react";
import { useId, useState } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";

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
}) {
	const { t } = useLanguage();
	const panelId = useId();
	const [open, setOpen] = useState(false);
	const label = t("settings.info.label", { title });
	return (
		<section
			className="setting"
			data-nested={nested ? "" : undefined}
			aria-labelledby={titleId}
		>
			<div className="setting-copy">
				<span className="setting-info-slot">
					{info && (
						<button
							type="button"
							className="setting-info"
							aria-expanded={open}
							aria-controls={panelId}
							aria-label={label}
							title={label}
							onClick={() => setOpen(!open)}
							onKeyDown={(event) => {
								// The panel is text only, so the focus stays here: Escape closes it.
								if (event.key === "Escape" && open) {
									event.stopPropagation();
									setOpen(false);
								}
							}}
						>
							<Info aria-hidden="true" size={18} />
						</button>
					)}
				</span>
				<h3 id={titleId}>{title}</h3>
				<div id={descriptionId} className="setting-description">
					{description}
				</div>
				{info && (
					<div id={panelId} className="setting-info-panel" hidden={!open}>
						{info}
					</div>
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
