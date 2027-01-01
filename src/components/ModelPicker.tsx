'use client'

import { Check, ChevronsUpDown, Search } from 'lucide-react'
import {
    AnimatePresence,
    animate,
    motion,
    useReducedMotion,
    type AnimationPlaybackControls,
    type Transition,
    type Variants,
} from 'motion/react'
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { type ThinkLevelId } from '../types/chat'
import { ThinkLevelScale } from './ThinkLevelScale'

export type PickerModel = {
    id: string
    name: string
    provider?: string
    icon?: React.ReactNode
    description?: string
    speed?: number
    intelligence?: number
    accent?: string
    inactive?: boolean
}

type Phase = 'closed' | 'open' | 'closing'
type Point = { x: number; y: number }
type RGB = readonly [number, number, number]

const PANEL_WIDTH = 304
const PANEL_RADIUS = 16
const LIST_MAX_HEIGHT = 244
const EDGE = 8
const METER_STEPS = 5
const ROLL_STAGGER = 0.014

const OPEN: Transition = { type: 'spring', duration: 0.42, bounce: 0.14 }
const CLOSE: Transition = { type: 'spring', duration: 0.36, bounce: 0.06 }
const SLIDE: Transition = { type: 'spring', duration: 0.3, bounce: 0.12 }
const ROLL: Transition = { type: 'spring', duration: 0.42, bounce: 0.1 }
const INSTANT: Transition = { duration: 0 }

// Spotlight Tabs physics & trail constants adapted vertically for the AI model list
const DT_FIRST = 1 / 60
const DT_MAX = 0.04
const PILL_K0 = 380
const PILL_K_LEAD = 320
const PILL_K_TRAIL = 190
const PILL_K_RATE = 7
const PILL_DAMPING = 1.0
const HOVER_K = 420
const HOVER_C = 36
const FADE_K = 200
const FADE_C = 26
const SPEED_THIN = 35
const FOCUS_THIN = 0.12
const FOCUS_K = 140
const FOCUS_C = 21
const FOCUS_MAX = 1.25
const BLOOM = 0.75
const REARM = 0.4
const PULSE_DECAY = 0.12
const FOLLOW_RATE = 9
const LIT_RATE = 9
const COVER_SPAN = 0.75
const COVER = 0.65

const TAB_DIM: RGB = [165, 165, 172]
const TAB_LIT: RGB = [255, 255, 255]
const DOT_INK: RGB = [28, 28, 32]
const DEFAULT_ACCENT_RGB: RGB = [255, 122, 85]

const DUST = Array.from({ length: 28 }, () => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.5 + Math.random() * 1.15,
    v: 0.04 + Math.random() * 0.09,
    p: Math.random() * 6,
}))

const RAYS = Array.from({ length: 9 }, (_, i) => ({
    o: (i - 4) / 4,
    a: 0.25 + Math.random() * 0.5,
    p: Math.random() * 6,
    s: 0.6 + Math.random() * 0.8,
}))

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const smooth = (u: number) => {
    const v = clamp(u)
    return v * v * (3 - 2 * v)
}
const mixRgb = (a: RGB, b: RGB, u: number) =>
    `${Math.round(lerp(a[0], b[0], u))},${Math.round(lerp(a[1], b[1], u))},${Math.round(lerp(a[2], b[2], u))}`

function parseHexRgb(hex?: string): RGB {
    if (!hex) return DEFAULT_ACCENT_RGB
    const clean = hex.trim().replace(/^#/, '')
    if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16)
        const g = parseInt(clean[1] + clean[1], 16)
        const b = parseInt(clean[2] + clean[2], 16)
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b]
    } else if (clean.length === 6) {
        const r = parseInt(clean.slice(0, 2), 16)
        const g = parseInt(clean.slice(2, 4), 16)
        const b = parseInt(clean.slice(4, 6), 16)
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b]
    }
    return DEFAULT_ACCENT_RGB
}

const shadeRgb = (c: RGB, factor: number): RGB => [
    clamp(Math.round(c[0] * factor), 0, 255),
    clamp(Math.round(c[1] * factor), 0, 255),
    clamp(Math.round(c[2] * factor), 0, 255),
]

const brightenRgb = (c: RGB, amount: number): RGB => [
    Math.round(lerp(c[0], 255, amount)),
    Math.round(lerp(c[1], 255, amount)),
    Math.round(lerp(c[2], 255, amount)),
]

type Spring = { x: number; v: number; k: number; c: number }
const makeSpring = (k: number, c: number): Spring => ({ x: 0, v: 0, k, c })
function pull(s: Spring, target: number, dt: number) {
    s.v += (s.k * (target - s.x) - s.c * s.v) * dt
    s.x += s.v * dt
}

const swapVariants: Variants = {
    enter: { opacity: 0, scale: 0.5, filter: 'blur(4px)' },
    center: { opacity: 1, scale: 1, filter: 'blur(0px)' },
    exit: { opacity: 0, scale: 0.5, filter: 'blur(4px)' },
}

function RollingText({ text, roll }: { text: string; roll: boolean }) {
    // letters keep their identity by occurrence, so the ones two names share slide into place instead of rolling
    const seen: Record<string, number> = {}
    const letters = [...text].map((char) => {
        seen[char] = (seen[char] ?? 0) + 1
        return { char, key: `${char}${seen[char]}` }
    })

    return (
        <span aria-hidden className="relative inline-flex whitespace-pre">
            <AnimatePresence mode="popLayout" initial={false}>
                {letters.map(({ char, key }, i) => (
                    <motion.span
                        key={key}
                        layout={roll ? 'position' : false}
                        initial={{ opacity: 0, y: '0.7em', filter: 'blur(3px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        exit={{ opacity: 0, y: '-0.7em', filter: 'blur(3px)', transition: roll ? { duration: 0.12 } : INSTANT }}
                        transition={roll ? { ...ROLL, delay: i * ROLL_STAGGER } : INSTANT}
                    >
                        {char}
                    </motion.span>
                ))}
            </AnimatePresence>
        </span>
    )
}

function Meter({ label, value }: { label: string; value: number }) {
    return (
        <span className="flex items-center gap-2">
            <span>{label}</span>
            <span className="flex items-center gap-[3px]" role="img" aria-label={`${value} of ${METER_STEPS}`}>
                {Array.from({ length: METER_STEPS }, (_, i) => (
                    <span
                        key={i}
                        className={cn(
                            'h-2.5 w-[3px] rounded-full bg-current transition-opacity duration-300',
                            i < value ? 'opacity-80' : 'opacity-15',
                        )}
                        style={{ transitionDelay: `${i * 30}ms` }}
                    />
                ))}
            </span>
        </span>
    )
}

export type ModelPickerProps = Omit<React.ComponentProps<'div'>, 'onChange' | 'defaultValue' | 'children'> & {
    models: PickerModel[]
    value?: string
    defaultValue?: string
    onChange?: (id: string) => void
    thinkingLevel?: ThinkLevelId
    onThinkingLevelChange?: (level: ThinkLevelId) => void
    searchable?: boolean
    defaultOpen?: boolean
}

function ModelPicker({
    models,
    value,
    defaultValue,
    onChange,
    thinkingLevel,
    onThinkingLevelChange,
    searchable = true,
    defaultOpen = false,
    className,
    ...props
}: ModelPickerProps) {
    const reduced = !!useReducedMotion()
    const id = useId()
    const listId = `${id}-list`
    const [inner, setInner] = useState(defaultValue ?? models[0]?.id)
    const [innerThinkLevel, setInnerThinkLevel] = useState<ThinkLevelId>('balanced')
    const activeThinkingLevel = thinkingLevel ?? innerThinkLevel
    const handleThinkingChange = (nextLevel: ThinkLevelId) => {
        if (thinkingLevel === undefined) {
            setInnerThinkLevel(nextLevel)
        }
        onThinkingLevelChange?.(nextLevel)
    }
    const selectedId = value ?? inner
    const selected = models.find((model) => model.id === selectedId) ?? models[0]
    const selectedRgb = useMemo(() => parseHexRgb(selected?.accent), [selected?.accent])
    const selectedRgbStr = `${selectedRgb[0]}, ${selectedRgb[1]}, ${selectedRgb[2]}`

    const [phase, setPhase] = useState<Phase>(defaultOpen ? 'open' : 'closed')
    const [foldTo, setFoldTo] = useState<string | undefined>(undefined)
    const [picked, setPicked] = useState<string | undefined>(undefined)
    const [query, setQuery] = useState('')
    const [active, setActive] = useState(() => Math.max(0, models.indexOf(selected)))
    const [hoverIndex, setHoverIndex] = useState<number>(-1)
    const [arrivalGlow, setArrivalGlow] = useState(false)

    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const triggerIconRef = useRef<HTMLSpanElement>(null)
    const surfaceRef = useRef<HTMLDivElement>(null)
    const contentRef = useRef<HTMLDivElement>(null)
    const listRef = useRef<HTMLDivElement>(null)
    const listInnerRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const hoverPillRef = useRef<HTMLDivElement>(null)
    const activePillRef = useRef<HTMLDivElement>(null)
    const activeCausticRef = useRef<HTMLDivElement>(null)
    const activeRimRef = useRef<HTMLDivElement>(null)
    const trailCanvasRef = useRef<HTMLCanvasElement>(null)

    const placeRef = useRef<Point>({ x: 0, y: 0 })
    const heightRef = useRef(0)
    const runningRef = useRef<AnimationPlaybackControls[]>([])
    const closeTimerRef = useRef<number | null>(null)
    const glowTimerRef = useRef<number | null>(null)
    const pulseTriggerRef = useRef<(() => void) | null>(null)
    const scrollFromKeyRef = useRef(false)

    const open = phase === 'open'
    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        return q ? models.filter((model) => `${model.name} ${model.provider ?? ''}`.toLowerCase().includes(q)) : models
    }, [models, query])
    const detailed = models.some((model) => model.description || model.speed || model.intelligence)
    const current = filtered[active]

    const modelRgbMap = useMemo(() => {
        const map = new Map<string, RGB>()
        for (const m of models) {
            map.set(m.id, parseHexRgb(m.accent))
        }
        return map
    }, [models])

    const clearCloseTimer = () => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current)
            closeTimerRef.current = null
        }
    }

    const triggerClosedArrivalGlow = () => {
        if (reduced) return
        if (glowTimerRef.current !== null) {
            window.clearTimeout(glowTimerRef.current)
        }
        setArrivalGlow(true)
        glowTimerRef.current = window.setTimeout(() => {
            setArrivalGlow(false)
            glowTimerRef.current = null
        }, 850)
    }

    const show = () => {
        clearCloseTimer()
        if (phase !== 'closed') {
            return
        }
        setQuery('')
        const idx = Math.max(0, models.indexOf(selected))
        setActive(idx)
        setHoverIndex(-1)
        setPhase('open')
    }

    // a mouse pick hands focus back without the keyboard ring, a keyboard one keeps it
    const close = (to: string | undefined, refocus: 'keyboard' | 'pointer' | false) => {
        clearCloseTimer()
        if (phase !== 'open') {
            return
        }
        setFoldTo(to)
        setHoverIndex(-1)
        setPhase(reduced ? 'closed' : 'closing')
        if (refocus) {
            triggerRef.current?.focus({ preventScroll: true, focusVisible: refocus === 'keyboard' } as FocusOptions)
        }
    }

    const choose = (model: PickerModel, via: 'keyboard' | 'pointer') => {
        clearCloseTimer()
        const changed = model.id !== selectedId
        if (value === undefined) {
            setInner(model.id)
        }
        if (changed) {
            onChange?.(model.id)
        } else {
            pulseTriggerRef.current?.()
        }
        setPicked(model.id)
        setHoverIndex(-1)
        triggerClosedArrivalGlow()

        if (reduced) {
            close(model.id, via)
            return
        }

        // Let the stretchy pill + glowing trail travel to the chosen AI and bloom inside the bubble before folding shut
        const settleMs = changed ? 580 : 240
        closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null
            close(model.id, via)
        }, settleMs)
    }

    useEffect(() => {
        return () => {
            clearCloseTimer()
            if (glowTimerRef.current !== null) {
                window.clearTimeout(glowTimerRef.current)
            }
        }
    }, [])

    // the panel is laid out in place from the first frame; a pill-shaped window opens around the chosen row and later folds back onto it
    useLayoutEffect(() => {
        const root = rootRef.current
        const trigger = triggerRef.current
        const pillIcon = triggerIconRef.current
        const surface = surfaceRef.current
        const content = contentRef.current
        const list = listRef.current
        if (phase === 'closed' || !root || !trigger || !pillIcon || !surface || !content || !list) {
            return
        }

        const pillWidth = trigger.offsetWidth
        const pillHeight = trigger.offsetHeight
        const height = content.offsetHeight
        const rootRect = root.getBoundingClientRect()
        // screen rects include any zoom or scale above the picker, while offsets and styles are in local pixels
        const scale = rootRect.width / root.offsetWidth || 1

        // the content offset that sits a row's icon and center exactly on the pill's
        const alignTo = (row: Element | null | undefined): Point | null => {
            const icon = row?.querySelector('[data-slot="model-picker-icon"]')
            if (!row || !icon) {
                return null
            }
            const box = content.getBoundingClientRect()
            const rowRect = row.getBoundingClientRect()
            return {
                x: (pillIcon.getBoundingClientRect().left - rootRect.left - (icon.getBoundingClientRect().left - box.left)) / scale,
                y: pillHeight / 2 - (rowRect.top + rowRect.height / 2 - box.top) / scale,
            }
        }
        const pillWindow = (at: Point) => {
            const top = -at.y
            const left = -at.x
            const right = PANEL_WIDTH - left - pillWidth
            const bottom = height - top - pillHeight
            return `inset(${top}px ${right}px ${bottom}px ${left}px round ${pillHeight / 2}px)`
        }
        const fullWindow = `inset(0px 0px 0px 0px round ${PANEL_RADIUS}px)`

        runningRef.current.forEach((control) => control.stop())
        runningRef.current = []

        if (phase === 'open') {
            const row = list.querySelector<HTMLElement>('[aria-selected="true"]')
            if (row && list.scrollHeight > list.clientHeight) {
                list.scrollTop = row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2
            }
            const aligned = alignTo(row) ?? { x: 0, y: 0 }
            const place = {
                x: Math.max(
                    (EDGE - rootRect.left) / scale,
                    Math.min(aligned.x, (window.innerWidth - EDGE - rootRect.left) / scale - PANEL_WIDTH),
                ),
                y: Math.max(
                    (EDGE - rootRect.top) / scale,
                    Math.min(aligned.y, (window.innerHeight - EDGE - rootRect.top) / scale - height),
                ),
            }
            placeRef.current = place
            heightRef.current = height
            content.style.transform = `translateX(${place.x}px) translateY(${place.y}px)`
            ;(searchable ? inputRef.current : list)?.focus({ preventScroll: true })

            if (reduced) {
                content.style.clipPath = fullWindow
                Object.assign(surface.style, {
                    left: `${place.x}px`,
                    top: `${place.y}px`,
                    width: `${PANEL_WIDTH}px`,
                    height: `${height}px`,
                    borderRadius: `${PANEL_RADIUS}px`,
                    opacity: '1',
                })
                return
            }
            content.style.clipPath = pillWindow(place)
            runningRef.current = [
                animate(content, { clipPath: fullWindow }, OPEN),
                animate(
                    surface,
                    {
                        left: [0, place.x],
                        top: [0, place.y],
                        width: [pillWidth, PANEL_WIDTH],
                        height: [pillHeight, height],
                        borderRadius: [pillHeight / 2, PANEL_RADIUS],
                    },
                    OPEN,
                ),
                animate(surface, { opacity: [0, 1] }, { duration: 0.12 }),
            ]
            return
        }

        // closing: the row being folded into rides back to the pill while everything around it clips away
        const from = placeRef.current
        const row = foldTo ? list.querySelector(`[data-id="${CSS.escape(foldTo)}"]`) : null
        const rowRect = row?.getBoundingClientRect()
        const listRect = list.getBoundingClientRect()
        // a row scrolled out of the list is hidden by its overflow, so folding onto it would end on an empty window
        const visible = rowRect && rowRect.top >= listRect.top - 1 && rowRect.bottom <= listRect.bottom + 1
        const aligned = visible ? alignTo(row) : null
        const to = aligned ?? from
        runningRef.current = [
            animate(content, { x: [from.x, to.x], y: [from.y, to.y], clipPath: pillWindow(to) }, CLOSE),
            animate(content, { opacity: aligned ? 1 : 0 }, { duration: 0.12 }),
            animate(
                surface,
                { left: 0, top: 0, width: pillWidth, height: pillHeight, borderRadius: pillHeight / 2 },
                CLOSE,
            ),
            animate(surface, { opacity: 0 }, { duration: 0.2, delay: 0.1 }),
        ]
        const finish = runningRef.current
        Promise.all(finish.map((control) => control.finished)).then(() => {
            if (runningRef.current === finish) {
                setPhase('closed')
            }
        })
    }, [phase, foldTo, reduced, searchable])

    useEffect(() => () => runningRef.current.forEach((control) => control.stop()), [])

    // filtering changes the panel height, so the surface follows it
    useEffect(() => {
        const content = contentRef.current
        const surface = surfaceRef.current
        if (!open || !content || !surface) {
            return
        }
        const observer = new ResizeObserver(() => {
            const height = content.offsetHeight
            if (height !== heightRef.current) {
                heightRef.current = height
                animate(surface, { height }, reduced ? INSTANT : SLIDE)
            }
        })
        observer.observe(content)
        return () => observer.disconnect()
    }, [open, reduced])

    useEffect(() => {
        if (!open) {
            return
        }
        const outside = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) {
                close(selectedId, false)
            }
        }
        const resize = () => close(selectedId, false)
        document.addEventListener('pointerdown', outside)
        window.addEventListener('resize', resize)
        return () => {
            document.removeEventListener('pointerdown', outside)
            window.removeEventListener('resize', resize)
        }
    }, [open, selectedId, reduced])

    // Keep latest selection, hover & color map readable inside the single 60fps animation frame loop
    const selectedIdRef = useRef(selected.id)
    const hoverIndexRef = useRef(hoverIndex)
    const filteredKey = useMemo(() => filtered.map((m) => m.id).join('|'), [filtered])
    const filteredKeyRef = useRef(filteredKey)
    const modelRgbMapRef = useRef(modelRgbMap)

    selectedIdRef.current = selected.id
    hoverIndexRef.current = hoverIndex
    filteredKeyRef.current = filteredKey
    modelRgbMapRef.current = modelRgbMap

    // Spotlight-Tabs vertical engine: dual-spring stretchy active pill, dashed hover well on pointed AI, colored dot-beam trail & bloom
    useLayoutEffect(() => {
        if (phase === 'closed') {
            pulseTriggerRef.current = null
            return
        }
        const innerEl = listInnerRef.current
        const activePill = activePillRef.current
        const causticEl = activeCausticRef.current
        const rimEl = activeRimRef.current
        const hoverPill = hoverPillRef.current
        const canvas = trailCanvasRef.current
        if (!innerEl || !activePill || !causticEl || !rimEl || !hoverPill || !canvas) {
            return
        }
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const T = makeSpring(PILL_K0, 0) // Top edge of active pill
        const B = makeSpring(PILL_K0, 0) // Bottom edge of active pill
        const HT = makeSpring(HOVER_K, HOVER_C) // Hover well top
        const HB = makeSpring(HOVER_K, HOVER_C) // Hover well bottom
        const HO = makeSpring(FADE_K, FADE_C) // Hover well opacity
        const FO = { x: 1, v: 0 } // Beam focus
        let BM = 0 // Beam center Y (follows pill center with lag)
        let bloomed = true
        let pulse = reduced ? 0 : 0.45
        let dirK = 0
        let placed = false
        let wasHidden = false
        let lastSelectedId = selectedIdRef.current
        let lastFilteredKey = filteredKeyRef.current
        let lastTime: number | null = null
        let beamT = 0
        let rafId = 0
        const litMap = new Map<string, number>()

        const initialRgb = modelRgbMapRef.current.get(selectedIdRef.current) ?? DEFAULT_ACCENT_RGB
        const curRgb: [number, number, number] = [initialRgb[0], initialRgb[1], initialRgb[2]]
        const hovRgb: [number, number, number] = [initialRgb[0], initialRgb[1], initialRgb[2]]

        pulseTriggerRef.current = () => {
            if (!reduced) {
                pulse = 1
            }
        }

        const frame = (now: number) => {
            const nowSec = now / 1000
            const dt = lastTime === null ? DT_FIRST : Math.min(DT_MAX, nowSec - lastTime)
            lastTime = nowSec
            if (!reduced) beamT = nowSec

            const rows = [...innerEl.querySelectorAll<HTMLElement>('[data-index]')]
            const selId = selectedIdRef.current
            const fKey = filteredKeyRef.current
            const rgbMap = modelRgbMapRef.current
            const targetRgb = rgbMap.get(selId) ?? DEFAULT_ACCENT_RGB

            const selectedRow = rows.find((r) => r.dataset.id === selId) ?? null
            const hoveredIdx = hoverIndexRef.current
            const hoveredRow =
                hoveredIdx >= 0 ? rows.find((r) => Number(r.dataset.index) === hoveredIdx) ?? null : null

            // Smoothly morph active accent color toward the newly chosen AI's signature color
            const colorRate = reduced ? 1 : Math.min(1, dt * 10)
            curRgb[0] += (targetRgb[0] - curRgb[0]) * colorRate
            curRgb[1] += (targetRgb[1] - curRgb[1]) * colorRate
            curRgb[2] += (targetRgb[2] - curRgb[2]) * colorRate

            const activeRgb: RGB = [Math.round(curRgb[0]), Math.round(curRgb[1]), Math.round(curRgb[2])]
            const hotTop = brightenRgb(activeRgb, 0.14)
            const hotFoot = shadeRgb(activeRgb, 0.84)
            const flashRgb = brightenRgb(activeRgb, 0.25)
            const activeRgbStr = `${activeRgb[0]},${activeRgb[1]},${activeRgb[2]}`
            const deepRgbStr = `${hotFoot[0]},${hotFoot[1]},${hotFoot[2]}`

            // 1. Sync active pill & detect selection vs filter layout changes
            if (selectedRow) {
                // Measure exact position relative to innerEl (offsetParent is innerEl because groups are static)
                const targetTop = selectedRow.offsetTop
                const targetBottom = targetTop + selectedRow.offsetHeight
                const selectionChanged = selId !== lastSelectedId
                const listLayoutChanged = fKey !== lastFilteredKey

                if (!placed || wasHidden || (listLayoutChanged && !selectionChanged) || reduced) {
                    T.x = targetTop
                    T.v = 0
                    B.x = targetBottom
                    B.v = 0
                    BM = (targetTop + targetBottom) / 2
                    HT.x = targetTop
                    HB.x = targetBottom
                    placed = true
                    wasHidden = false
                    if (selectionChanged && reduced) {
                        pulse = 0
                    }
                } else if (selectionChanged) {
                    const currentMid = (T.x + B.x) / 2
                    const nextMid = (targetTop + targetBottom) / 2
                    dirK = nextMid >= currentMid ? 1 : -1
                    FO.x = Math.min(FO.x, 0.52)
                    bloomed = false
                }

                lastSelectedId = selId
                lastFilteredKey = fKey

                if (!reduced) {
                    const lead = dirK > 0 ? 'B' : 'T'
                    const kT = lead === 'T' ? PILL_K_LEAD : PILL_K_TRAIL
                    const kB = lead === 'B' ? PILL_K_LEAD : PILL_K_TRAIL
                    T.k += (kT - T.k) * Math.min(1, dt * PILL_K_RATE)
                    B.k += (kB - B.k) * Math.min(1, dt * PILL_K_RATE)
                    T.c = 2 * Math.sqrt(T.k) * PILL_DAMPING
                    B.c = 2 * Math.sqrt(B.k) * PILL_DAMPING
                    pull(T, targetTop, dt)
                    pull(B, targetBottom, dt)
                }

                const h = Math.max(8, B.x - T.x)
                const midTarget = T.x + h / 2

                // Beam focus & arrival bloom
                const speed = Math.abs(T.v) + Math.abs(B.v)
                const fTarget = speed > SPEED_THIN ? FOCUS_THIN : 1
                FO.v += (FOCUS_K * (fTarget - FO.x) - FOCUS_C * FO.v) * dt
                FO.x += FO.v * dt
                const fo = clamp(FO.x, 0, FOCUS_MAX)
                if (fo > BLOOM && !bloomed) {
                    bloomed = true
                    pulse = 1
                }
                if (fo < REARM) {
                    bloomed = false
                }
                pulse *= Math.pow(PULSE_DECAY, dt)

                BM += (midTarget - BM) * Math.min(1, dt * FOLLOW_RATE)
                if (reduced) {
                    BM = midTarget
                }

                const f = clamp(fo)
                const activeOpacity = phase === 'closing' ? 0 : 1

                // Write active ink pill + per-AI glowing interior
                activePill.style.opacity = String(activeOpacity)
                activePill.style.transform = `translate3d(0, ${T.x.toFixed(2)}px, 0)`
                activePill.style.height = `${h.toFixed(2)}px`
                activePill.style.borderColor = `rgba(${activeRgbStr}, ${(0.32 + 0.52 * pulse).toFixed(3)})`
                activePill.style.boxShadow = [
                    '0 8px 20px -6px rgba(0, 0, 0, 0.72)',
                    `inset 0 0 ${(14 + 18 * pulse).toFixed(1)}px rgba(${activeRgbStr}, ${(0.16 + 0.34 * pulse).toFixed(3)})`,
                    `0 0 ${(14 + 20 * pulse).toFixed(1)}px -2px rgba(${deepRgbStr}, ${(0.2 + 0.4 * pulse).toFixed(3)})`,
                ].join(', ')

                const causticTopAlpha = (0.18 * f + 0.36 * pulse).toFixed(3)
                const causticLeftAlpha = (0.15 * f + 0.3 * pulse).toFixed(3)
                const causticCoreAlpha = (0.1 * f + 0.24 * pulse).toFixed(3)
                causticEl.style.background = [
                    `radial-gradient(85% 110% at 50% 0%, rgba(${activeRgbStr},${causticTopAlpha}), transparent 72%)`,
                    `radial-gradient(65% 120% at 12% 50%, rgba(${deepRgbStr},${causticLeftAlpha}), transparent 75%)`,
                    `radial-gradient(95% 95% at 50% 50%, rgba(${activeRgbStr},${causticCoreAlpha}), transparent 85%)`,
                ].join(', ')

                rimEl.style.opacity = (0.5 + 0.5 * clamp(f + pulse * 0.5)).toFixed(3)
                rimEl.style.background = `radial-gradient(closest-side, rgba(${activeRgbStr}, 0.95), rgba(${deepRgbStr}, 0.6), transparent)`

                // Draw vertical colored dot-beam & trailing wake on canvas behind row labels
                const cw = innerEl.offsetWidth
                const ch = innerEl.offsetHeight
                if (cw > 0 && ch > 0) {
                    const dpr = Math.min(window.devicePixelRatio || 2, 3)
                    const bw = Math.round(cw * dpr)
                    const bh = Math.round(ch * dpr)
                    if (canvas.width !== bw || canvas.height !== bh) {
                        canvas.width = bw
                        canvas.height = bh
                    }
                    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
                    ctx.clearRect(0, 0, cw, ch)

                    if (phase !== 'closing') {
                        const lag = midTarget - BM
                        const absLag = Math.abs(lag)
                        const isMoving = absLag > 2.2
                        const pillClipTop = T.x + 1.5
                        const pillClipHeight = Math.max(0, h - 3)
                        const wakeClipTop = (isMoving ? Math.min(T.x, BM - h * 0.45) : T.x) + 1.5
                        const wakeClipBottom = (isMoving ? Math.max(B.x, BM + h * 0.45) : B.x) - 1.5
                        const wakeClipHeight = Math.max(0, wakeClipBottom - wakeClipTop)

                        ctx.save()
                        ctx.beginPath()
                        ctx.roundRect(1.5, wakeClipTop, Math.max(0, cw - 3), wakeClipHeight, 8.5)
                        ctx.clip()

                        // Glowing trailing wake connecting BM (lagging origin) to the moving pill
                        if (absLag > 1.5) {
                            const wakeTop = Math.min(BM, midTarget) - h * 0.45
                            const wakeBottom = Math.max(BM, midTarget) + h * 0.45
                            const wakeGrad = ctx.createLinearGradient(
                                0,
                                lag >= 0 ? wakeTop : wakeBottom,
                                0,
                                lag >= 0 ? wakeBottom : wakeTop,
                            )
                            wakeGrad.addColorStop(0, `rgba(${deepRgbStr},0)`)
                            wakeGrad.addColorStop(
                                0.45,
                                `rgba(${deepRgbStr},${(0.18 + 0.16 * clamp(absLag / 40)).toFixed(3)})`,
                            )
                            wakeGrad.addColorStop(
                                0.85,
                                `rgba(${activeRgbStr},${(0.26 + 0.22 * clamp(absLag / 40)).toFixed(3)})`,
                            )
                            wakeGrad.addColorStop(1, `rgba(${activeRgbStr},0)`)
                            ctx.fillStyle = wakeGrad
                            ctx.beginPath()
                            ctx.roundRect(2, wakeTop, Math.max(0, cw - 4), Math.max(0, wakeBottom - wakeTop), 9)
                            ctx.fill()
                        }

                        // Grid of crisp dots strictly contained inside the chosen AI pill & travel corridor
                        const PITCH = 10
                        const halfW = cw / 2
                        const trailReach = Math.max(h * 0.5, absLag + h * 0.45)
                        const hot = smooth((f - 0.35) / 0.4)
                        const rays = RAYS.map((r) => ({
                            cx: halfW + r.o * halfW * 0.65,
                            br: 0.55 + 0.45 * Math.sin(beamT * r.s + r.p),
                            a: r.a,
                        }))

                        const minY = Math.max(4, Math.ceil((wakeClipTop + 2) / PITCH) * PITCH)
                        const maxY = Math.min(ch - 4, Math.floor((wakeClipBottom - 2) / PITCH) * PITCH)

                        for (let y = minY; y <= maxY; y += PITCH) {
                            const insidePill = y >= T.x + 2.5 && y <= B.x - 2.5
                            const distToCenter = Math.abs(y - midTarget)
                            const distToTrail =
                                isMoving &&
                                y >= Math.min(BM, midTarget) - h * 0.4 &&
                                y <= Math.max(BM, midTarget) + h * 0.4
                                    ? 0
                                    : distToCenter
                            const vBand = insidePill
                                ? 1
                                : isMoving && distToTrail === 0
                                  ? clamp(1 - Math.abs(y - midTarget) / Math.max(20, trailReach))
                                  : 0
                            if (vBand <= 0.02) continue

                            for (let x = 12; x <= cw - 12; x += PITCH) {
                                const edgeFade = smooth((halfW - 6 - Math.abs(x - halfW)) / 34)
                                if (edgeFade <= 0.02) continue
                                let breath = 0
                                let sum = 0
                                for (const r of rays) {
                                    const k = 1 / (1 + Math.abs(x - r.cx) / 22)
                                    breath += k * r.a * r.br
                                    sum += k * r.a
                                }
                                const wave = sum > 0 ? breath / sum : 0.75
                                const inActiveCore = insidePill && Math.abs(x - halfW) < halfW * lerp(0.55, 0.92, f)
                                const inTrail =
                                    !insidePill &&
                                    isMoving &&
                                    vBand > 0.14 &&
                                    Math.abs(x - halfW) < halfW * lerp(0.32, 0.7, vBand)

                                if (inActiveCore || inTrail) {
                                    const strength = inActiveCore ? 0.55 + 0.45 * wave : vBand * 0.75
                                    const dotRadius =
                                        (inActiveCore ? lerp(1.0, 1.85, strength) : lerp(0.8, 1.45, vBand)) *
                                        (1 + 0.18 * pulse)
                                    const rowMix = clamp((x - 12) / Math.max(1, cw - 24))
                                    const accent: RGB = [
                                        lerp(lerp(hotTop[0], hotFoot[0], rowMix), flashRgb[0], clamp(pulse)),
                                        lerp(lerp(hotTop[1], hotFoot[1], rowMix), flashRgb[1], clamp(pulse)),
                                        lerp(lerp(hotTop[2], hotFoot[2], rowMix), flashRgb[2], clamp(pulse)),
                                    ]
                                    const alpha =
                                        (inActiveCore ? 0.28 + 0.26 * f + 0.35 * pulse : 0.32 * vBand) *
                                        edgeFade *
                                        (0.65 + 0.35 * wave)
                                    ctx.fillStyle = `rgba(${mixRgb(DOT_INK, accent, Math.max(0.6, hot))},${alpha.toFixed(3)})`
                                    ctx.beginPath()
                                    ctx.arc(x, y, dotRadius, 0, Math.PI * 2)
                                    ctx.fill()
                                } else if (isMoving && vBand > 0.14 && edgeFade > 0.25) {
                                    ctx.strokeStyle = `rgba(${activeRgbStr},${(0.2 * vBand * edgeFade * (0.6 + 0.4 * pulse)).toFixed(3)})`
                                    ctx.lineWidth = 0.85
                                    ctx.setLineDash([1.5, 2])
                                    ctx.beginPath()
                                    ctx.arc(x, y, 1.65, 0, Math.PI * 2)
                                    ctx.stroke()
                                    ctx.setLineDash([])
                                }
                            }
                        }

                        // Drifting motes strictly clipped inside the chosen AI pill
                        ctx.save()
                        ctx.beginPath()
                        ctx.roundRect(2, pillClipTop, Math.max(0, cw - 4), pillClipHeight, 8)
                        ctx.clip()
                        for (const d of DUST) {
                            const yy = (((d.y - beamT * d.v) % 1) + 1) % 1
                            const my = pillClipTop + 2 + yy * Math.max(1, pillClipHeight - 4)
                            const mx = 12 + d.x * Math.max(1, cw - 24) + Math.sin(beamT + d.p) * 2.5
                            const twinkle = 0.45 + 0.55 * Math.sin(beamT * 2.2 + d.p)
                            const alpha =
                                (0.16 + 0.36 * (1 - Math.abs(my - midTarget) / Math.max(18, h))) *
                                twinkle *
                                (0.65 + 0.55 * pulse)
                            if (alpha <= 0.02) continue
                            ctx.fillStyle = `rgba(${mixRgb(hotTop, flashRgb, clamp(pulse))},${clamp(alpha).toFixed(3)})`
                            ctx.beginPath()
                            ctx.arc(mx, my, d.s * (1 + 0.18 * pulse), 0, Math.PI * 2)
                            ctx.fill()
                        }
                        ctx.restore()
                        ctx.restore()
                    }
                }

                // Light up labels, icons, and checkmarks on BOTH the active covered row and the pointed/hovered row
                for (const row of rows) {
                    const rowId = row.dataset.id ?? ''
                    const rowTop = row.offsetTop
                    const rowH = row.offsetHeight || 36
                    const rowCenter = rowTop + rowH / 2
                    const isSel = rowId === selId
                    const prevLit = litMap.get(rowId) ?? (isSel ? 1 : 0)
                    const nextLit = prevLit + ((isSel ? 1 : 0) - prevLit) * Math.min(1, dt * LIT_RATE)
                    litMap.set(rowId, nextLit)

                    const cov = clamp(1 - Math.abs(rowCenter - midTarget) / (rowH * COVER_SPAN))
                    const over = clamp((Math.min(B.x, rowTop + rowH) - Math.max(T.x, rowTop)) / rowH)
                    const gate = clamp((over - 0.35) / 0.5)
                    const k = Math.max(cov * COVER, nextLit) * gate
                    const isHov = hoveredRow === row && !isSel

                    const textAlpha = isSel || k > 0.08 ? lerp(0.68, 1, k) : isHov ? 0.96 : 0.65
                    const rowColor = mixRgb(TAB_DIM, TAB_LIT, clamp((textAlpha - 0.65) / 0.35))
                    row.style.color = `rgb(${rowColor})`

                    const rowAccent = rgbMap.get(rowId) ?? DEFAULT_ACCENT_RGB
                    const iconWrap = row.querySelector<HTMLElement>('[data-slot="model-picker-icon"]')
                    if (iconWrap) {
                        const iconMix = nextLit * gate
                        if (iconMix > 0.03) {
                            iconWrap.style.color = `rgb(${mixRgb(TAB_LIT, activeRgb, iconMix)})`
                            iconWrap.style.filter = `drop-shadow(0 0 ${(5 + 5 * pulse).toFixed(1)}px rgba(${activeRgbStr},${(0.4 * iconMix + 0.45 * pulse * iconMix).toFixed(3)}))`
                        } else if (isHov) {
                            iconWrap.style.color = `rgb(${rowAccent[0]},${rowAccent[1]},${rowAccent[2]})`
                            iconWrap.style.filter = `drop-shadow(0 0 5px rgba(${rowAccent[0]},${rowAccent[1]},${rowAccent[2]},0.45))`
                        } else {
                            iconWrap.style.color = ''
                            iconWrap.style.filter = ''
                        }
                    }

                    const checkEl = row.querySelector<HTMLElement>('[data-slot="model-picker-check"]')
                    if (checkEl) {
                        checkEl.style.color = `rgb(${activeRgbStr})`
                        checkEl.style.opacity = phase === 'closing' ? '0' : (0.78 + 0.22 * clamp(gate + pulse)).toFixed(3)
                        checkEl.style.filter = `drop-shadow(0 0 ${(6 + 6 * pulse).toFixed(1)}px rgba(${activeRgbStr},${(0.5 + 0.45 * pulse).toFixed(3)}))`
                    }
                }
            } else {
                wasHidden = true
                activePill.style.opacity = '0'
                ctx.clearRect(0, 0, canvas.width, canvas.height)
            }

            // 2. Dashed hover well (follows the exact pointed AI row with that model's color accent)
            const showHover = hoveredRow !== null && hoveredRow !== selectedRow && phase !== 'closing'
            if (showHover && hoveredRow) {
                const targetTop = hoveredRow.offsetTop
                const targetBottom = targetTop + hoveredRow.offsetHeight
                const hoveredId = hoveredRow.dataset.id ?? ''
                const targetHovRgb = rgbMap.get(hoveredId) ?? DEFAULT_ACCENT_RGB
                const hovRate = reduced || HO.x < 0.05 ? 1 : Math.min(1, dt * 14)
                hovRgb[0] += (targetHovRgb[0] - hovRgb[0]) * hovRate
                hovRgb[1] += (targetHovRgb[1] - hovRgb[1]) * hovRate
                hovRgb[2] += (targetHovRgb[2] - hovRgb[2]) * hovRate

                if (HO.x < 0.02) {
                    HT.x = targetTop
                    HT.v = 0
                    HB.x = targetBottom
                    HB.v = 0
                } else if (!reduced) {
                    pull(HT, targetTop, dt)
                    pull(HB, targetBottom, dt)
                } else {
                    HT.x = targetTop
                    HB.x = targetBottom
                }

                const hRgbStr = `${Math.round(hovRgb[0])},${Math.round(hovRgb[1])},${Math.round(hovRgb[2])}`
                hoverPill.style.borderColor = `rgba(${hRgbStr}, 0.45)`
                hoverPill.style.background = `radial-gradient(90% 120% at 15% 50%, rgba(${hRgbStr}, 0.14), rgba(255, 255, 255, 0.04) 75%)`
            }
            if (reduced) {
                HO.x = showHover ? 1 : 0
            } else {
                pull(HO, showHover ? 1 : 0, dt)
            }
            hoverPill.style.opacity = String(clamp(HO.x))
            hoverPill.style.transform = `translate3d(0, ${HT.x.toFixed(2)}px, 0)`
            hoverPill.style.height = `${Math.max(0, HB.x - HT.x).toFixed(2)}px`

            rafId = window.requestAnimationFrame(frame)
        }

        rafId = window.requestAnimationFrame(frame)
        return () => {
            window.cancelAnimationFrame(rafId)
            pulseTriggerRef.current = null
        }
    }, [phase, reduced])

    // Auto-scroll ONLY when navigating by keyboard so pointer hover never jumps rows under the cursor
    useEffect(() => {
        if (!scrollFromKeyRef.current) {
            return
        }
        scrollFromKeyRef.current = false
        const list = listRef.current
        const row = list?.querySelector<HTMLElement>(`[data-index="${active}"]`)
        if (!open || !list || !row) {
            return
        }
        if (row.offsetTop < list.scrollTop) {
            list.scrollTop = Math.max(0, row.offsetTop - 6)
        } else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 12
        }
    }, [active, open])

    const onPanelKey = (event: React.KeyboardEvent) => {
        const insideScale =
            document.activeElement instanceof Element &&
            !!document.activeElement.closest('[data-slot="think-level-scale"]')

        if (event.key === 'Escape') {
            event.preventDefault()
            close(selectedId, 'keyboard')
            return
        }
        if (insideScale) {
            return
        }

        const count = filtered.length
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            if (count) {
                scrollFromKeyRef.current = true
                const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
                setActive(next)
                setHoverIndex(next)
            }
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault()
            scrollFromKeyRef.current = true
            const next = event.key === 'Home' ? 0 : Math.max(0, count - 1)
            setActive(next)
            setHoverIndex(next)
        } else if (event.key === 'Enter') {
            event.preventDefault()
            if (current) {
                choose(current, 'keyboard')
            }
        } else if (event.key === 'Tab') {
            close(selectedId, false)
        }
    }

    const onTriggerKey = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            show()
        }
    }

    let index = -1
    const groups: { provider?: string; items: { model: PickerModel; index: number }[] }[] = []
    for (const model of filtered) {
        index += 1
        const last = groups[groups.length - 1]
        if (last && last.provider === model.provider) {
            last.items.push({ model, index })
        } else {
            groups.push({ provider: model.provider, items: [{ model, index }] })
        }
    }

    if (!selected) {
        return null
    }

    // a pick already flies the row into place, so only outside changes to value roll the name
    const roll = !reduced && selected.id !== picked

    return (
        <div ref={rootRef} data-slot="model-picker" className={cn('relative inline-flex', className)} {...props}>
            <button
                ref={triggerRef}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-label={`Modèle : ${selected.name}`}
                onClick={() => (open ? close(selectedId, 'pointer') : show())}
                onKeyDown={onTriggerKey}
                style={{
                    backgroundImage: arrivalGlow
                        ? `radial-gradient(85% 130% at 50% 0%, rgba(${selectedRgbStr}, 0.28), rgba(${selectedRgbStr}, 0.08) 72%)`
                        : `radial-gradient(85% 120% at 20% 50%, rgba(${selectedRgbStr}, 0.12), transparent 72%)`,
                    boxShadow: arrivalGlow
                        ? `inset 0 0 14px rgba(${selectedRgbStr}, 0.34), 0 0 18px -2px rgba(${selectedRgbStr}, 0.5)`
                        : `inset 0 0 10px rgba(${selectedRgbStr}, 0.12)`,
                    borderColor: arrivalGlow ? `rgba(${selectedRgbStr}, 0.65)` : `rgba(${selectedRgbStr}, 0.26)`,
                }}
                className={cn(
                    'relative flex h-8 cursor-pointer items-center gap-2 overflow-hidden rounded-full border pr-2 pl-2.5 text-[13px] font-medium text-white outline-none transition-all duration-300 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/25',
                    phase !== 'closed' && 'opacity-0',
                )}
            >
                <span
                    ref={triggerIconRef}
                    style={{
                        color: `rgb(${selectedRgbStr})`,
                        filter: arrivalGlow
                            ? `drop-shadow(0 0 8px rgba(${selectedRgbStr}, 0.85))`
                            : `drop-shadow(0 0 4px rgba(${selectedRgbStr}, 0.4))`,
                    }}
                    className="grid size-4 place-items-center transition-[color,filter] duration-300"
                >
                    <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                            key={selected.id}
                            variants={swapVariants}
                            initial="enter"
                            animate="center"
                            exit="exit"
                            transition={roll ? ROLL : INSTANT}
                            className="col-start-1 row-start-1 grid size-4 place-items-center"
                        >
                            {selected.icon}
                        </motion.span>
                    </AnimatePresence>
                </span>
                <span className="max-sm:hidden">
                    <RollingText text={selected.name} roll={roll} />
                </span>
                <motion.span
                    className="grid place-items-center"
                    animate={{ opacity: phase === 'closed' ? 0.45 : 0 }}
                    transition={reduced || phase !== 'closed' ? INSTANT : { duration: 0.25 }}
                >
                    <ChevronsUpDown className="size-3.5" />
                </motion.span>
            </button>

            {phase !== 'closed' && (
                <>
                    <div
                        ref={surfaceRef}
                        aria-hidden
                        className="pointer-events-none absolute top-0 left-0 z-50 border border-black/[0.08] bg-white opacity-0 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.25)] dark:border-white/[0.08] dark:bg-[#1c1c1c] dark:shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)]"
                    />
                    <div
                        ref={contentRef}
                        data-slot="model-picker-panel"
                        onKeyDown={onPanelKey}
                        className={cn(
                            'absolute top-0 left-0 z-50 flex flex-col [clip-path:inset(50%)]',
                            phase === 'closing' && 'pointer-events-none',
                        )}
                        style={{ width: PANEL_WIDTH }}
                    >
                        {searchable && (
                            <div className="flex h-10 items-center gap-2 border-b border-black/[0.06] px-3.5 text-black/40 dark:border-white/[0.06] dark:text-white/40">
                                <Search className="size-3.5 shrink-0" />
                                <input
                                    ref={inputRef}
                                    value={query}
                                    onChange={(event) => {
                                        clearCloseTimer()
                                        setQuery(event.target.value)
                                        setActive(0)
                                        setHoverIndex(-1)
                                    }}
                                    placeholder="Chercher un modèle"
                                    role="combobox"
                                    aria-expanded={open}
                                    aria-controls={listId}
                                    aria-activedescendant={current ? `${id}-option-${active}` : undefined}
                                    aria-label="Chercher un modèle"
                                    className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-black outline-none placeholder:text-black/35 dark:text-white dark:placeholder:text-white/35"
                                />
                            </div>
                        )}

                        <div
                            ref={listRef}
                            id={listId}
                            role="listbox"
                            tabIndex={searchable ? undefined : -1}
                            aria-label="Models"
                            aria-activedescendant={!searchable && current ? `${id}-option-${active}` : undefined}
                            onPointerLeave={() => setHoverIndex(-1)}
                            className="relative overflow-y-auto p-1.5 outline-none [scrollbar-width:none]"
                            style={{ maxHeight: LIST_MAX_HEIGHT }}
                        >
                            {/* Important: group wrappers MUST stay position:static so every row's offsetTop is relative to listInnerRef */}
                            <div ref={listInnerRef} className="relative">
                                {/* Dashed hover well (follows the pointed AI model) */}
                                <div
                                    ref={hoverPillRef}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 right-0 left-0 z-[1] rounded-[10px] border border-dashed border-white/25 bg-white/[0.04] opacity-0"
                                />

                                {/* Stretchy active ink pill with per-AI glowing interior & rimlight */}
                                <div
                                    ref={activePillRef}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-0 right-0 left-0 z-[2] overflow-hidden rounded-[10px] border bg-[#111111]/95 opacity-0"
                                >
                                    <div
                                        ref={activeCausticRef}
                                        className="pointer-events-none absolute inset-0 rounded-[10px]"
                                    />
                                    <div
                                        ref={activeRimRef}
                                        className="pointer-events-none absolute top-0 right-3 left-3 h-[1.5px] rounded-full"
                                    />
                                </div>

                                {/* Vertical dot-beam & trailing wake canvas */}
                                <canvas
                                    ref={trailCanvasRef}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 z-[3] size-full"
                                />

                                {groups.map((group, g) => (
                                    <div
                                        key={`${group.provider ?? ''}-${g}`}
                                        role="group"
                                        aria-label={group.provider}
                                    >
                                        {group.provider && (
                                            <div className="relative z-10 px-2.5 pt-2 pb-1 text-[11px] font-medium text-black/35 dark:text-white/35">
                                                {group.provider}
                                            </div>
                                        )}
                                        {group.items.map(({ model, index: i }) => {
                                            const isSelected = model.id === selected.id
                                            return (
                                                <div
                                                    key={model.id}
                                                    id={`${id}-option-${i}`}
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    data-id={model.id}
                                                    data-index={i}
                                                    onPointerEnter={() => {
                                                        if (active !== i) setActive(i)
                                                        if (hoverIndex !== i) setHoverIndex(i)
                                                    }}
                                                    onPointerMove={() => {
                                                        if (active !== i) setActive(i)
                                                        if (hoverIndex !== i) setHoverIndex(i)
                                                    }}
                                                    onMouseDown={(event) => event.preventDefault()}
                                                    onClick={() => choose(model, 'pointer')}
                                                    className={cn(
                                                        'relative z-10 flex h-9 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors',
                                                        isSelected || i === active || model.id === foldTo
                                                            ? 'text-black/95 dark:text-white'
                                                            : 'text-black/65 dark:text-white/65',
                                                    )}
                                                >
                                                    <span
                                                        data-slot="model-picker-icon"
                                                        className="relative grid size-4 shrink-0 place-items-center transition-[color,filter] duration-150"
                                                    >
                                                        {model.icon}
                                                    </span>
                                                    <span className={cn('relative min-w-0 flex-1 truncate', model.inactive && !isSelected && 'opacity-55')}>
                                                        {model.name}
                                                    </span>
                                                    {model.inactive && (
                                                        <span className="relative shrink-0 text-[10px] font-medium tracking-wide text-black/40 dark:text-white/40">
                                                            Inactif
                                                        </span>
                                                    )}
                                                    {isSelected && (
                                                        <Check
                                                            data-slot="model-picker-check"
                                                            className={cn(
                                                                'relative size-3.5 shrink-0 transition-opacity duration-150',
                                                                phase === 'closing' && 'opacity-0',
                                                            )}
                                                        />
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                ))}
                                {!filtered.length && (
                                    <div className="relative z-10 px-2.5 py-6 text-center text-[13px] text-black/40 dark:text-white/40">
                                        No models match
                                    </div>
                                )}
                            </div>
                        </div>

                        {detailed && current && (
                            <div className="flex flex-col gap-2 border-t border-black/[0.06] px-3.5 py-3 text-[12px] text-black/45 dark:border-white/[0.06] dark:text-white/45">
                                <span className="relative grid">
                                    <AnimatePresence mode="popLayout" initial={false}>
                                        <motion.span
                                            key={current.id}
                                            initial={{ opacity: 0, y: 4, filter: 'blur(3px)' }}
                                            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                                            exit={{ opacity: 0, y: -4, filter: 'blur(3px)' }}
                                            transition={reduced ? INSTANT : SLIDE}
                                            className="col-start-1 row-start-1 truncate text-black/70 dark:text-white/70"
                                        >
                                            {current.description ?? current.name}
                                        </motion.span>
                                    </AnimatePresence>
                                </span>
                                <span className="flex items-center gap-5">
                                    {current.speed !== undefined && <Meter label="Speed" value={current.speed} />}
                                    {current.intelligence !== undefined && (
                                        <Meter label="Intelligence" value={current.intelligence} />
                                    )}
                                </span>
                                <ThinkLevelScale
                                    value={activeThinkingLevel}
                                    onChange={handleThinkingChange}
                                    accentColor={current.accent ?? selected.accent}
                                />
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}

export { ModelPicker }
export default ModelPicker
