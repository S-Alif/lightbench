import { useEffect, useRef, useState } from 'react'
import { api } from '../../api/client.js'
import Icon from '../../components/icons/Icon.jsx'
import { btn } from '../../components/ui/buttonStyles.js'
import { Field, inputCls } from '../../components/ui/Field.jsx'
import { Seg } from '../../components/ui/Seg.jsx'
import { Switch } from '../../components/ui/Switch.jsx'
import { downloadBlob } from '../../lib/zip.js'
import { InPanel } from '../../components/layout/Workspace.jsx'
import { fmtBytes } from '../../lib/format.js'
import { Slider } from '../settings/controls.jsx'
import { folderMissing, saveTarget } from './SaveTo.jsx'

export const CANVAS_DEFAULTS = { preset: '1:1', width: 1080, height: 1080, background: '#ffffff', transparent: false, fmt: 'jpg', quality: 92, free: false }
const PRESETS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] }
const MIN_SIZE = 0.03      // same rule as the server
const SNAP = 0.012         // how close (fraction of the canvas) before edges and centres snap
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

const newItem = (id, rect) => ({ id, fit: 'cover', radius: 0, border: 0, border_colour: '#ffffff', ...rect })

// starting layouts only place pictures; everything stays movable afterwards
function layout(template, count, width, height) {
	const gapX = 0.02, gapY = 0.02 * width / height
	const rects = []
	if (template === 'hero' && count > 1) {
		const side = count - 1, heroWidth = 0.6
		rects.push({ x: gapX, y: gapY, w: heroWidth - gapX, h: 1 - 2 * gapY })
		for (let index = 0; index < side; index++) {
			const cellHeight = (1 - gapY - side * gapY) / side
			rects.push({ x: heroWidth + gapX, y: gapY + index * (cellHeight + gapY), w: 1 - heroWidth - 2 * gapX, h: cellHeight })
		}
		return rects
	}
	const columns = template === 'row' ? count : template === 'column' ? 1 : Math.ceil(Math.sqrt(count * width / height))
	const rows = Math.ceil(count / columns)
	const cellWidth = (1 - (columns + 1) * gapX) / columns, cellHeight = (1 - (rows + 1) * gapY) / rows
	for (let index = 0; index < count; index++) {
		rects.push({ x: gapX + (index % columns) * (cellWidth + gapX), y: gapY + Math.floor(index / columns) * (cellHeight + gapY), w: cellWidth, h: cellHeight })
	}
	return rects
}

// free canvas: drag, resize, stack. the browser view is a preview; the server renders the real file
export function CanvasPanel({ files, options, setOptions, placed, setPlaced, onRemove, save, local }) {
	const [selected, setSelected] = useState(null)
	const [guides, setGuides] = useState({ x: null, y: null })
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const [result, setResult] = useState(null)
	const canvasRef = useRef(null)
	const [canvasPx, setCanvasPx] = useState(400)
	const set = (patch) => setOptions((current) => ({ ...current, ...patch }))
	const { width, height } = options
	const urlOf = (id) => files.find((entry) => entry.id === id)?.url
	useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url) }, [result])
	useEffect(() => { setResult(null) }, [files, options, placed])

	// keep placed pictures in step with the strip: drop removed ones, cascade new ones
	useEffect(() => {
		setPlaced((current) => {
			const ids = new Set(files.map((entry) => entry.id))
			const kept = current.filter((item) => ids.has(item.id))
			const fresh = files.filter((entry) => !kept.some((item) => item.id === entry.id))
			if (kept.length === current.length && fresh.length === 0) return current
			if (kept.length === 0) return layout('grid', fresh.length, width, height).map((rect, index) => newItem(fresh[index].id, rect))
			return [...kept, ...fresh.map((entry, index) => {
				const w = 0.4, h = clamp(0.4 * width / height, MIN_SIZE, 1), shift = (index % 6) * 0.04
				return newItem(entry.id, { x: clamp(0.1 + shift, 0, 1 - w), y: clamp(0.1 + shift, 0, 1 - h), w, h })
			})]
		})
	}, [files, setPlaced, width, height])

	useEffect(() => {
		if (!canvasRef.current) return undefined
		const watcher = new ResizeObserver(([entry]) => setCanvasPx(entry.contentRect.width))
		watcher.observe(canvasRef.current)
		return () => watcher.disconnect()
	}, [files.length])

	const update = (id, patch) => setPlaced((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
	const applyTemplate = (template) => setPlaced((current) => layout(template, current.length, width, height).map((rect, index) => ({ ...current[index], ...rect })))
	const restack = (id, toFront) => setPlaced((current) => { const item = current.find((entry) => entry.id === id); const rest = current.filter((entry) => entry.id !== id); return toFront ? [...rest, item] : [item, ...rest] })

	const chosen = placed.find((item) => item.id === selected)
	const pickPreset = (preset) => set(preset === 'custom' ? { preset } : { preset, width: PRESETS[preset][0], height: PRESETS[preset][1] })

	// snap one axis: the start, middle and end of the moving picture against the canvas and the other pictures
	const snapAxis = (start, size, lines, parts) => {
		let best = null
		for (const part of parts) {
			const at = start + size * part
			for (const line of lines) {
				const gap = line - at
				if (Math.abs(gap) < SNAP && (best === null || Math.abs(gap) < Math.abs(best.gap))) best = { gap, line }
			}
		}
		return best
	}

	const beginDrag = (event, item, mode, corner) => {
		event.preventDefault()
		event.stopPropagation()
		setSelected(item.id)
		canvasRef.current.focus({ preventScroll: true })
		const rect = canvasRef.current.getBoundingClientRect()
		const origin = { x: event.clientX, y: event.clientY, item }
		const others = placed.filter((entry) => entry.id !== item.id)
		const linesX = [0, 0.5, 1, ...others.flatMap((entry) => [entry.x, entry.x + entry.w / 2, entry.x + entry.w])]
		const linesY = [0, 0.5, 1, ...others.flatMap((entry) => [entry.y, entry.y + entry.h / 2, entry.y + entry.h])]
		let started = mode === 'resize', latest = null, frame = 0
		document.body.style.userSelect = 'none'
		document.body.style.cursor = mode === 'move' ? 'grabbing' : (corner.right === corner.bottom ? 'nwse-resize' : 'nesw-resize')

		const apply = () => {
			frame = 0
			const dx = (latest.clientX - origin.x) / rect.width, dy = (latest.clientY - origin.y) / rect.height
			let { x, y, w, h } = origin.item
			let guideX = null, guideY = null
			if (mode === 'move') {
				x = clamp(x + dx, 0, 1 - w)
				y = clamp(y + dy, 0, 1 - h)
				const snapX = snapAxis(x, w, linesX, [0, 0.5, 1]), snapY = snapAxis(y, h, linesY, [0, 0.5, 1])
				if (snapX) { x = clamp(x + snapX.gap, 0, 1 - w); guideX = snapX.line }
				if (snapY) { y = clamp(y + snapY.gap, 0, 1 - h); guideY = snapY.line }
			} else {
				// the opposite corner stays put; the grabbed corner follows the pointer
				const anchorX = corner.right ? x : x + w, anchorY = corner.bottom ? y : y + h
				let cornerX = clamp((corner.right ? x + w : x) + dx, 0, 1), cornerY = clamp((corner.bottom ? y + h : y) + dy, 0, 1)
				const snapX = snapAxis(cornerX, 0, linesX, [0]), snapY = snapAxis(cornerY, 0, linesY, [0])
				if (snapX) { cornerX = snapX.line; guideX = snapX.line }
				if (snapY) { cornerY = snapY.line; guideY = snapY.line }
				w = Math.abs(cornerX - anchorX)
				h = Math.abs(cornerY - anchorY)
				if (!options.free) {
					const roomX = corner.right ? 1 - anchorX : anchorX, roomY = corner.bottom ? 1 - anchorY : anchorY
					const factor = clamp(Math.max(w / origin.item.w, h / origin.item.h), MIN_SIZE / Math.min(origin.item.w, origin.item.h), Math.min(roomX / origin.item.w, roomY / origin.item.h))
					w = origin.item.w * factor
					h = origin.item.h * factor
				}
				w = Math.max(w, MIN_SIZE)
				h = Math.max(h, MIN_SIZE)
				x = clamp(corner.right ? anchorX : anchorX - w, 0, 1 - w)
				y = clamp(corner.bottom ? anchorY : anchorY - h, 0, 1 - h)
			}
			update(item.id, { x, y, w, h })
			setGuides({ x: guideX, y: guideY })
		}
		const move = (moved) => {
			// a plain tap selects without nudging the picture
			if (!started && Math.hypot(moved.clientX - origin.x, moved.clientY - origin.y) < 4) return
			started = true
			latest = moved
			if (!frame) frame = requestAnimationFrame(apply)
		}
		const finish = () => {
			window.removeEventListener('pointermove', move)
			window.removeEventListener('pointerup', finish)
			window.removeEventListener('pointercancel', finish)
			if (frame) { cancelAnimationFrame(frame); apply() }
			document.body.style.userSelect = ''
			document.body.style.cursor = ''
			setGuides({ x: null, y: null })
		}
		window.addEventListener('pointermove', move)
		window.addEventListener('pointerup', finish)
		window.addEventListener('pointercancel', finish)
	}

	// arrows nudge the selected picture (shift = bigger steps), delete removes it
	const onKeyDown = (event) => {
		if (!chosen) return
		const step = event.shiftKey ? 0.05 : 0.005
		const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
		if (arrows[event.key]) {
			event.preventDefault()
			const [dx, dy] = arrows[event.key]
			update(chosen.id, { x: clamp(chosen.x + dx, 0, 1 - chosen.w), y: clamp(chosen.y + dy, 0, 1 - chosen.h) })
		} else if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault()
			onRemove(chosen.id)
			setSelected(null)
		}
	}

	const make = async () => {
		setBusy(true)
		setError('')
		try {
			const folder = saveTarget(save, local)
			const order = placed.map((item) => files.find((entry) => entry.id === item.id).file)
			const body = {
				width, height, background: options.background, transparent: options.transparent, fmt: options.fmt, quality: options.quality,
				items: placed.map((item, index) => ({ file: index, x: item.x, y: item.y, w: item.w, h: item.h, fit: item.fit, radius: item.radius, border: item.border, border_colour: item.border_colour })),
			}
			const answer = await api.toolsCanvas(order, folder ? { ...body, save_to: folder } : body)
			setResult({ blob: answer.blob, url: answer.blob ? URL.createObjectURL(answer.blob) : '', info: answer.info })
		} catch (failure) {
			setError(failure.message)
		}
		setBusy(false)
	}

	const checker = { backgroundImage: 'conic-gradient(#0000000f 25%, transparent 0 50%, #0000000f 0 75%, transparent 0)', backgroundSize: '16px 16px' }

	return (
		<>
			<InPanel>
				<div className="space-y-6">
			<div className="space-y-6">
				<div className="space-y-5">
					<Field label="Canvas size">
						<select value={options.preset} onChange={(event) => pickPreset(event.target.value)} aria-label="Canvas size" className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] ring-1 ring-line">
							{Object.entries(PRESETS).map(([name, [w, h]]) => <option key={name} value={name}>{name} · {w}×{h}</option>)}
							<option value="custom">Custom</option>
						</select>
						{options.preset === 'custom' && (
							<div className="mt-2 flex items-center gap-2">
								<input type="number" min={200} max={8000} value={width} aria-label="Canvas width" onChange={(event) => set({ width: clamp(+event.target.value || 200, 200, 8000) })} className={inputCls} />
								<span className="text-muted">×</span>
								<input type="number" min={200} max={8000} value={height} aria-label="Canvas height" onChange={(event) => set({ height: clamp(+event.target.value || 200, 200, 8000) })} className={inputCls} />
							</div>
						)}
					</Field>
					<Field label="Starting layout" hint="Only places the pictures. You can move everything afterwards.">
						<div className="flex flex-wrap gap-2">
							{[['grid', 'Grid'], ['hero', 'One big'], ['row', 'Row'], ['column', 'Column']].map(([template, label]) => (
								<button key={template} type="button" onClick={() => applyTemplate(template)} className={btn('secondary', 'sm')}>{label}</button>
							))}
						</div>
					</Field>
				</div>
				<div className="space-y-5">
					<Field label="Background">
						<input type="color" value={options.background} disabled={options.transparent} onChange={(event) => set({ background: event.target.value })} aria-label="Background colour" className="h-10 w-full cursor-pointer rounded-xl bg-sunken p-1 ring-1 ring-line disabled:opacity-40" />
						<Switch checked={options.transparent} onChange={(transparent) => set({ transparent, fmt: transparent ? 'png' : options.fmt })} title="Transparent" hint="Saved as PNG" />
					</Field>
					<Field label="Format">
						<Seg label="Format" value={options.fmt} onChange={(fmt) => set({ fmt })} disabled={options.transparent} options={[['jpg', 'JPG'], ['png', 'PNG']]} />
					</Field>
					<Switch checked={options.free} onChange={(free) => set({ free })} title="Free resize" hint="Off: corners keep the picture's shape" />
				</div>
			</div>

			{chosen ? (
				<div className="space-y-4 rounded-2xl bg-sunken p-4 ring-1 ring-line">
					<Seg label="Fit" value={chosen.fit} onChange={(fit) => update(chosen.id, { fit })} options={[['cover', 'Fill (crop)'], ['contain', 'Show whole']]} />
					<Slider label="Corners" min={0} max={50} value={chosen.radius} onChange={(radius) => update(chosen.id, { radius })} format={(value) => `${value}%`} />
					<Slider label="Border" min={0} max={3} step={0.1} value={+(chosen.border * 100).toFixed(1)} onChange={(value) => update(chosen.id, { border: value / 100 })} format={(value) => `${value}%`} />
					{chosen.border > 0 && <input type="color" value={chosen.border_colour} onChange={(event) => update(chosen.id, { border_colour: event.target.value })} aria-label="Border colour" className="h-10 w-full cursor-pointer rounded-xl bg-surface p-1 ring-1 ring-line" />}
					<div className="flex flex-wrap gap-2">
						<button type="button" onClick={() => restack(chosen.id, true)} className={btn('secondary', 'sm')}>Bring to front</button>
						<button type="button" onClick={() => restack(chosen.id, false)} className={btn('secondary', 'sm')}>Send to back</button>
						<button type="button" onClick={() => { onRemove(chosen.id); setSelected(null) }} className={btn('ghost', 'sm')}>Remove</button>
					</div>
				</div>
			) : <p className="text-sm text-muted">Click a picture to change its fit, corners and border. Drag it to move, drag a corner dot to resize, arrow keys nudge.</p>}

			<div className="flex flex-wrap items-center gap-3">
				<button type="button" disabled={placed.length < 1 || busy || folderMissing(save, local)} onClick={make} className={btn('primary', 'md')}><Icon name="image" className="size-4" />{busy ? 'Working…' : 'Make image'}</button>
				<span className="tnum text-sm text-muted">{width}×{height}px</span>
			</div>
				</div>
			</InPanel>
			<div className="space-y-5">
			<div className="rounded-xl bg-sunken p-3 ring-1 ring-line">
				<div className="mx-auto" style={{ width: `min(100%, calc((100dvh - 20rem) * ${width / height}))` }}>
					<div ref={canvasRef} tabIndex={0} onKeyDown={onKeyDown} onPointerDown={() => setSelected(null)} className="relative w-full select-none outline-none" style={{ aspectRatio: `${width} / ${height}`, containerType: 'size', background: options.transparent ? undefined : options.background, ...(options.transparent ? checker : {}) }}>
						<div className="absolute inset-0 overflow-hidden">
							{placed.map((item) => (
								<div key={item.id} onPointerDown={(event) => beginDrag(event, item, 'move')} className={`absolute box-border cursor-grab overflow-hidden active:cursor-grabbing ${selected === item.id ? 'outline-2 -outline-offset-2 outline-accent' : 'hover:outline-2 hover:-outline-offset-2 hover:outline-accent/50'}`}
									style={{
										left: `${item.x * 100}%`, top: `${item.y * 100}%`, width: `${item.w * 100}%`, height: `${item.h * 100}%`, touchAction: 'none',
										border: item.border ? `${item.border * 100}cqw solid ${item.border_colour}` : undefined,
										borderRadius: `calc(min(${item.w * 100}cqw, ${item.h * 100}cqh) * ${item.radius / 100})`,
									}}>
									<img src={urlOf(item.id)} alt="" draggable={false} className="pointer-events-none size-full" style={{ objectFit: item.fit === 'cover' ? 'cover' : 'contain' }} />
								</div>
							))}
						</div>
						{chosen && [[false, false], [true, false], [false, true], [true, true]].map(([right, bottom]) => {
							// big enough to grab, never so big that it covers a small picture
							const hit = clamp(Math.min(chosen.w, chosen.h) * canvasPx * 0.45, 18, 40)
							return (
								<div key={`${right}${bottom}`} aria-hidden="true" onPointerDown={(event) => beginDrag(event, chosen, 'resize', { right, bottom })}
									className={`absolute grid place-items-center ${right === bottom ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}
									style={{ width: hit, height: hit, left: `${(chosen.x + (right ? chosen.w : 0)) * 100}%`, top: `${(chosen.y + (bottom ? chosen.h : 0)) * 100}%`, transform: 'translate(-50%, -50%)', touchAction: 'none' }}>
									<span className="size-3.5 rounded-full bg-white shadow ring-2 ring-accent" />
								</div>
							)
						})}
						{guides.x !== null && <div className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: `${guides.x * 100}%` }} />}
						{guides.y !== null && <div className="pointer-events-none absolute inset-x-0 h-px bg-accent" style={{ top: `${guides.y * 100}%` }} />}
					</div>
				</div>
			</div>

			{error && <p role="alert" className="rounded-xl bg-bad/10 px-4 py-3 text-sm text-bad">{error}</p>}
			{result && (result.blob ? (
				<div className="space-y-3">
					<div className="overflow-hidden rounded-xl bg-sunken p-3 ring-1 ring-line"><img src={result.url} alt="Result" className="mx-auto max-h-[70vh] max-w-full object-contain" /></div>
					<div className="flex flex-wrap items-center gap-3">
						<button type="button" onClick={() => downloadBlob(result.blob, `canvas.${result.info.ext}`)} className={btn('primary', 'md')}><Icon name="download" className="size-4" />Download</button>
						<span className="tnum text-sm text-muted">{result.info.width}×{result.info.height} · {fmtBytes(result.blob.size)}</span>
					</div>
				</div>
			) : <p className="text-sm text-ok">Saved as {result.info.saved[0]}</p>)}
					</div>
		</>
	)
}
