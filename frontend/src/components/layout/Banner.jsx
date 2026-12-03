// a banner to display some info
export function Banner({ tone = 'warn', children }) {
	return (
		<p className={`mb-6 rounded-lg px-4 py-3 text-sm ring-1 ${tone === 'warn' ? 'border-l-2 border-warn bg-surface text-ink ring-line' : 'bg-surface text-muted ring-line'}`}>
			{children}
		</p>
	)
}
