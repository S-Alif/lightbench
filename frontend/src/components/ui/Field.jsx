export function Field({ label, hint, children, className = '' }) {
	return (
		<div className={`space-y-2 ${className}`}>
			{(label || hint) && (
				<div className="flex items-baseline justify-between gap-3">
					{label && <span className="text-[13px] font-medium text-ink">{label}</span>}
					{hint && <span className="text-right text-xs text-muted">{hint}</span>}
				</div>
			)}
			{children}
		</div>
	)
}

export const inputCls = 'h-10 w-full min-w-0 rounded-lg bg-surface px-3 text-sm ring-1 ring-line placeholder:text-muted/70 hover:ring-muted/40 focus:ring-2 focus:ring-accent focus:outline-none'
