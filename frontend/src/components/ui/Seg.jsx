// form pieces
export function Seg({ value, options, onChange, disabled, label }) {
	return (
		<div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg bg-sunken p-0.5">
			{options.map(([optionValue, text]) => (
				<button key={String(optionValue)} type="button" role="radio" aria-checked={value === optionValue} disabled={disabled}
					onClick={() => onChange(optionValue)}
					className={`h-8 rounded-md px-2 text-[13px] font-medium transition-colors ${value === optionValue ? 'bg-surface text-ink ring-1 ring-line' : 'text-muted hover:text-ink'}`}>
					{text}
				</button>
			))}
		</div>
	)
}
