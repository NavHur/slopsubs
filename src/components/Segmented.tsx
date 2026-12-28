import { OptionButton } from "./OptionButton";

/** Choices side by side; the one matching `value`, if any, is on. */
export function Segmented<T extends string>({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: readonly { value: T; label: string }[];
	value: T;
	onChange: (value: T) => void;
}) {
	return (
		<fieldset aria-label={label} className="flex pl-0.5">
			{options.map((option) => (
				<OptionButton
					key={option.value}
					label={option.label}
					on={option.value === value}
					onClick={() => onChange(option.value)}
					compact
					className="-ml-0.5 max-sm:font-stretch-75%"
				/>
			))}
		</fieldset>
	);
}
