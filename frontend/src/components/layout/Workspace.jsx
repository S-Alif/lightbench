import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../icons/Icon.jsx'

const SlotContext = createContext(null)

// title row shared by every page
export function PageHeader({ title, description, actions, back }) {
	return (
		<header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-5 pt-6 sm:px-6 lg:px-8">
			<div className="min-w-0">
				{back && (
					<button type="button" onClick={back.onClick} className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><Icon name="left" className="size-4" />{back.label}</button>
				)}
				<h1 className="text-xl font-semibold tracking-tight">{title}</h1>
				{description && <div className="mt-1 max-w-3xl text-sm text-muted">{description}</div>}
			</div>
			{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
		</header>
	)
}

// a page that scrolls on its own and uses the full width (history, job)
export function Page({ children, ...header }) {
	return (
		<div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
			<PageHeader {...header} />
			<div className="px-4 pb-10 sm:px-6 lg:px-8">{children}</div>
		</div>
	)
}

// stage on the left, options panel on the right (like an editor); stacked on phones.
// `panel` is rendered as is; components deeper in the tree can add to it with <InPanel>.
export function Workspace({ children, panel, panelFooter, panelTitle = 'Options', ...header }) {
	const [slot, setSlot] = useState(null)
	return (
		<SlotContext.Provider value={slot}>
			<div className="md:flex md:min-h-0 md:flex-1">
				<section className="min-w-0 md:flex-1 md:overflow-y-auto">
					<PageHeader {...header} />
					<div className="space-y-5 px-4 pb-10 sm:px-6 lg:px-8">{children}</div>
				</section>
				<aside aria-label={panelTitle} className="border-t border-line bg-surface/50 md:flex md:w-[22rem] md:shrink-0 md:flex-col md:border-l md:border-t-0 xl:w-[26rem]">
					<div className="space-y-5 p-4 sm:p-5 md:min-h-0 md:flex-1 md:overflow-y-auto">
						{panel}
						<div ref={setSlot} className="space-y-5" />
					</div>
					{panelFooter && <div className="space-y-3 border-t border-line bg-surface p-4 sm:p-5">{panelFooter}</div>}
				</aside>
			</div>
		</SlotContext.Provider>
	)
}

export function InPanel({ children }) {
	const slot = useContext(SlotContext)
	return slot ? createPortal(children, slot) : null
}

// a quiet placeholder for a stage that has nothing to show yet
export function EmptyStage({ icon = 'image', title, children }) {
	return (
		<div className="grid min-h-72 place-items-center rounded-xl border border-dashed border-line px-6 py-12 text-center">
			<div className="max-w-sm space-y-2">
				<Icon name={icon} className="mx-auto size-7 text-muted" />
				<p className="font-medium">{title}</p>
				{children && <p className="text-sm text-muted">{children}</p>}
			</div>
		</div>
	)
}
