// buttons
const BTN_BASE = 'btn inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-45 disabled:pointer-events-none select-none whitespace-nowrap'

const BTN_VARIANT = {
	primary: 'bg-accent text-accent-ink hover:bg-accent/90',
	secondary: 'bg-surface text-ink ring-1 ring-line hover:bg-sunken hover:ring-muted/40',
	ghost: 'text-muted hover:text-ink hover:bg-sunken',
	danger: 'bg-bad text-white hover:bg-bad/90',
	dangerSoft: 'text-bad ring-1 ring-bad/40 hover:bg-bad/10',
}

const BTN_SIZE = { sm: 'h-8 px-3 text-[13px]', md: 'h-10 px-4 text-sm', lg: 'h-11 px-5 text-[15px]' }

export const btn = (variant = 'secondary', size = 'md', extra = '') => `${BTN_BASE} ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${extra}`
