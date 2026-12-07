import { useRef, useState } from 'react'
import { Seg } from '../ui/Seg.jsx'

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const ZOOMS = [[1, 'Fit'], [2, '2×'], [4, '4×'], [8, '8×']]

// original on the left, result on the right, one draggable divider.
// zoom magnifies both together; when zoomed, move the pointer (or drag a finger) over the picture to look around.
export function CompareSlider({ before, after, width, height, alt }) {
	const [position, setPosition] = useState(50)          // % of the width that shows the "before" side
	const [zoom, setZoom] = useState(1)
	const [origin, setOrigin] = useState('50% 50%')
	const box = useRef(null)
	const dragging = useRef(false)

	const place = (event) => {
		const rect = box.current.getBoundingClientRect()
		setPosition(clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100))
	}
	const onPointerDown = (event) => {
		if (zoom > 1 && !event.target.closest('[data-handle]')) return      // zoomed: the picture pans, only the handle moves the divider
		dragging.current = true
		box.current.setPointerCapture(event.pointerId)
		place(event)
	}
	const onPointerMove = (event) => {
		if (dragging.current) return place(event)
		if (zoom > 1) {
			const rect = box.current.getBoundingClientRect()
			setOrigin(`${clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100)}% ${clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100)}%`)
		}
	}
	const onKeyDown = (event) => {
		const step = event.shiftKey ? 10 : 2
		if (event.key === 'ArrowLeft') setPosition((current) => clamp(current - step, 0, 100))
		else if (event.key === 'ArrowRight') setPosition((current) => clamp(current + step, 0, 100))
		else if (event.key === 'Home') setPosition(0)
		else if (event.key === 'End') setPosition(100)
		else return
		event.preventDefault()
	}

	const layer = { transform: `scale(${zoom})`, transformOrigin: origin }
	return (
		<div className="flex flex-col items-center gap-3">
			<div
				ref={box}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={() => { dragging.current = false }}
				onPointerCancel={() => { dragging.current = false }}
				className="relative select-none overflow-hidden rounded-lg bg-black"
				style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(70vh * ${width / height}))`, touchAction: 'none', cursor: zoom > 1 ? 'zoom-in' : 'ew-resize' }}
			>
				<img src={after} alt={alt ? `${alt} (after)` : 'After'} draggable={false} className="absolute inset-0 size-full object-fill" style={layer} />
				{/* the clip is applied to the frame, not the picture, so zooming never moves the divider */}
				<div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
					<img src={before} alt={alt ? `${alt} (before)` : 'Before'} draggable={false} className="absolute inset-0 size-full object-fill" style={layer} />
				</div>
				<span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-xs font-medium text-white">Before</span>
				<span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-xs font-medium text-white">After</span>
				<div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow" style={{ left: `${position}%` }} />
				<div
					data-handle
					role="slider" tabIndex={0} aria-label="Compare before and after" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(position)}
					onKeyDown={onKeyDown}
					className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize place-items-center rounded-full bg-white text-black shadow-lg"
					style={{ left: `${position}%` }}
				>
					<svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 7-5 5 5 5M15 7l5 5-5 5" /></svg>
				</div>
			</div>
			<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
				<div className="w-56"><Seg label="Zoom" value={zoom} onChange={(next) => { setZoom(next); if (next === 1) setOrigin('50% 50%') }} options={ZOOMS} /></div>
				<p className="text-xs text-muted">The &ldquo;before&rdquo; is a preview copy (up to 2048 px), not your original file.</p>
			</div>
		</div>
	)
}
