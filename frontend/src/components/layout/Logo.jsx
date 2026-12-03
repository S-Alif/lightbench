import Icon from '../icons/Icon.jsx'

// the original sparkles mark, coloured by the theme accent
export function Logo({ className = 'size-7' }) {
	return (
		<span role="img" aria-label="Lightbench" className={`grid shrink-0 place-items-center rounded-lg bg-accent text-accent-ink ${className}`}>
			<Icon name="sparkles" className="size-[62%]" />
		</span>
	)
}
