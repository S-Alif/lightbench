import Icon from '../icons/Icon.jsx'

export function Section({ title, icon, children, defaultOpen = true, aside }) {
	return (
		<details open={defaultOpen} className="group rounded-xl bg-surface ring-1 ring-line">
			<summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 hover:bg-sunken/60 rounded-xl [&::-webkit-details-marker]:hidden">
				{icon && 
					<Icon name={icon} className="size-4.5 text-muted" />
				}
				<span className="flex-1 text-sm font-semibold">{title}</span>
				{aside}
				<Icon name="right" className="size-4 text-muted transition group-open:rotate-90" />
			</summary>
			<div className="space-y-6 border-t border-line px-4 pb-5 pt-4">{children}</div>
		</details>
	)
}
