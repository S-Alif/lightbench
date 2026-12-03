import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../components/icons/Icon.jsx'
import { btn } from '../components/ui/buttonStyles.js'
import { Workspace } from '../components/layout/Workspace.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { CanvasPanel, CANVAS_DEFAULTS } from '../features/tools/CanvasPanel.jsx'
import { CollagePanel, COLLAGE_DEFAULTS } from '../features/tools/CollagePanel.jsx'
import { ConvertPanel, CONVERT_DEFAULTS } from '../features/tools/ConvertPanel.jsx'
import { FileStrip } from '../features/tools/FileStrip.jsx'
import { PalettePanel } from '../features/tools/PalettePanel.jsx'
import { SaveTo } from '../features/tools/SaveTo.jsx'
import { SplitPanel, SPLIT_DEFAULTS } from '../features/tools/SplitPanel.jsx'
import { useStored } from '../hooks/usePersistentState.js'

const TOOLS = [['convert', 'Convert'], ['collage', 'Collage'], ['canvas', 'Canvas'], ['split', 'Split'], ['palette', 'Colours']]
const INFO = {
	convert: 'Change format, shrink, compress to a size, adjust colour and remove hidden data such as GPS location. Works on many pictures at once.',
	collage: 'Put several pictures in one grid. Use the arrows on a picture to change the order.',
	canvas: 'Place pictures anywhere on a canvas: drag, resize, round the corners, add borders. Pictures always stay inside the canvas.',
	split: 'Cut one picture into equal tiles. Uses the first picture.',
	palette: 'Find the main colours of a picture. Uses the first picture.',
}
let nextId = 1

export default function ToolsPage({ system }) {
	const toast = useToast()
	const [tool, setTool] = useStored('lightbench.tools.tool', 'convert')
	const [files, setFiles] = useState([])
	const [convertOptions, setConvertOptions] = useStored('lightbench.tools.convert', CONVERT_DEFAULTS)
	const [collageOptions, setCollageOptions] = useStored('lightbench.tools.collage', COLLAGE_DEFAULTS)
	const [canvasOptions, setCanvasOptions] = useStored('lightbench.tools.canvas', CANVAS_DEFAULTS)
	const [placed, setPlaced] = useState([])
	const [splitOptions, setSplitOptions] = useStored('lightbench.tools.split', SPLIT_DEFAULTS)
	const [save, setSave] = useStored('lightbench.tools.save', { mode: 'download', folder: '' })
	const [dragging, setDragging] = useState(false)
	const inputRef = useRef(null)
	const local = Boolean(system?.local)
	const urls = useRef(new Map())

	const addFiles = useCallback((picked) => {
		const images = [...picked].filter((file) => file.type.startsWith('image/'))
		if (images.length < picked.length) toast('Only pictures can be used here')
		setFiles((current) => [...current, ...images.map((file) => {
			const url = URL.createObjectURL(file)
			const id = nextId++
			urls.current.set(id, url)
			return { id, file, url }
		})])
	}, [toast])
	const remove = (id) => { URL.revokeObjectURL(urls.current.get(id)); urls.current.delete(id); setFiles((current) => current.filter((entry) => entry.id !== id)) }
	const clear = () => { setPlaced([]); urls.current.forEach((url) => URL.revokeObjectURL(url)); urls.current.clear(); setFiles([]) }
	const move = (index, step) => setFiles((current) => { const copy = [...current]; [copy[index], copy[index + step]] = [copy[index + step], copy[index]]; return copy })
	useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), [])

	const dropProps = {
		onDragOver: (event) => { event.preventDefault(); setDragging(true) },
		onDragLeave: () => setDragging(false),
		onDrop: (event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) },
	}
	const current = tool in { convert: 1, collage: 1, canvas: 1, split: 1, palette: 1 } ? tool : 'convert'

	return (
		<Workspace
			title="Picture tools"
			description="Everyday jobs for pictures. Runs on your computer; nothing is kept after you download or save the results."
			actions={files.length > 0 && (
				<>
					<button type="button" onClick={() => inputRef.current?.click()} className={btn('secondary', 'sm')}><Icon name="plus" className="size-4" />Add pictures</button>
					<button type="button" onClick={clear} className={btn('ghost', 'sm')}>Clear all</button>
				</>
			)}
			panelTitle="Tool options"
			panel={files.length === 0 && <p className="text-sm text-muted">Add some pictures and the options for <b className="text-ink">{TOOLS.find(([key]) => key === current)[1]}</b> appear here.</p>}
			panelFooter={files.length > 0 && current !== 'palette' && local ? <SaveTo local={local} save={save} setSave={setSave} /> : null}
		>
			<div {...dropProps} className="space-y-5">
				<div role="tablist" aria-label="Tool" className="flex gap-1 overflow-x-auto border-b border-line">
					{TOOLS.map(([key, label]) => (
						<button key={key} type="button" role="tab" aria-selected={current === key} onClick={() => setTool(key)}
							className={`-mb-px h-10 shrink-0 border-b-2 px-3.5 text-sm font-medium transition-colors ${current === key ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{label}</button>
					))}
				</div>
				<p className="text-sm text-muted">{INFO[current]}</p>

				{files.length === 0 ? (
					<button type="button" onClick={() => inputRef.current?.click()} className={`grid min-h-[20rem] w-full place-items-center rounded-xl border border-dashed text-center transition-colors md:min-h-[calc(100dvh-22rem)] ${dragging ? 'border-accent bg-accent/10' : 'border-line bg-surface/60 hover:border-accent/60 hover:bg-surface'}`}>
						<span className="space-y-3">
							<span className="mx-auto grid size-14 place-items-center rounded-xl bg-accent/15 text-accent"><Icon name="upload" className="size-7" /></span>
							<span className="block text-lg font-semibold">Drop pictures here or click to choose</span>
							<span className="block text-sm text-muted">JPG, PNG, WebP, BMP and TIFF</span>
						</span>
					</button>
				) : (
					<div className={`rounded-xl bg-surface p-4 ring-1 ${dragging ? 'ring-2 ring-accent' : 'ring-line'}`}>
						<FileStrip files={files} onRemove={remove} onMove={current === 'collage' ? move : undefined} />
					</div>
				)}
				<input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(event) => { addFiles(event.target.files); event.target.value = '' }} />

				{files.length > 0 && (
					<>
						{current === 'convert' && <ConvertPanel files={files} options={{ ...CONVERT_DEFAULTS, ...convertOptions }} setOptions={setConvertOptions} save={save} local={local} />}
						{current === 'collage' && <CollagePanel files={files} options={{ ...COLLAGE_DEFAULTS, ...collageOptions }} setOptions={setCollageOptions} save={save} local={local} />}
						{current === 'canvas' && <CanvasPanel files={files} options={{ ...CANVAS_DEFAULTS, ...canvasOptions }} setOptions={setCanvasOptions} placed={placed} setPlaced={setPlaced} onRemove={remove} save={save} local={local} />}
						{current === 'split' && <SplitPanel entry={files[0]} options={{ ...SPLIT_DEFAULTS, ...splitOptions }} setOptions={setSplitOptions} save={save} local={local} />}
						{current === 'palette' && <PalettePanel entry={files[0]} />}
					</>
				)}
			</div>
		</Workspace>
	)
}
