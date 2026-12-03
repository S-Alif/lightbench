import Icon from '../icons/Icon.jsx'

// thumbnail on top, details underneath (like Drive or Dropbox): the file name is never covered by buttons.
// `media` fills the thumbnail, `overlay` holds small badges/buttons over it, children are the caption.
export function CardShell({ media, overlay, onClick, label, children, className = '', ratio = 'aspect-4/3' }) {
	return (
		<div className={`group flex min-w-0 flex-col overflow-hidden rounded-xl bg-surface ring-1 ring-line transition-colors ${onClick ? 'hover:ring-accent/60' : ''} ${className}`}>
			<div className={`relative w-full overflow-hidden bg-sunken ${ratio}`}>
				{media}
				{onClick && <button type="button" onClick={onClick} aria-label={label} className="absolute inset-0 cursor-pointer" />}
				{overlay}
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3">{children}</div>
		</div>
	)
}

export const Empty = ({ kind }) => (
	<div className="absolute inset-0 grid place-items-center text-muted">
		<Icon name={kind === 'video' ? 'video' : 'image'} className="size-10 opacity-50" />
	</div>
)

// round icon button over a thumbnail
export const overlayBtn = 'z-10 grid size-8 place-items-center rounded-lg bg-black/60 text-white backdrop-blur transition-colors hover:bg-accent hover:text-accent-ink'
// small labelled button in a caption
export const captionBtn = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] min-w-8 justify-center font-medium text-muted ring-1 ring-line transition-colors hover:bg-sunken hover:text-ink'
