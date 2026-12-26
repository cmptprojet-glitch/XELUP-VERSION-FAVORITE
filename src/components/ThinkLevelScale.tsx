'use client'

import React, { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { type ThinkLevelId } from '../types/chat'

type RGB = [number, number, number]

export interface ThinkLevelOption {
    id: ThinkLevelId
    name: string
}

export const THINK_LEVELS: ThinkLevelOption[] = [
    { id: 'quick', name: 'Quick' },
    { id: 'balanced', name: 'Balanced' },
    { id: 'deep', name: 'Deep' },
    { id: 'max', name: 'Max' },
    { id: 'marathon', name: 'Marathon' },
]

const RECOMMENDED_INDEX = 1 // Balanced

const TAU = Math.PI * 2
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const smooth = (a: number, b: number, v: number): number => {
    const k = clamp((v - a) / (b - a))
    return k * k * (3 - 2 * k)
}
const outCubic = (k: number): number => 1 - Math.pow(1 - k, 3)
const outBack = (k: number): number => {
    const c = 1.25
    const u = k - 1
    return 1 + (c + 1) * u * u * u + c * u * u
}

function hash(a: number, b: number, c: number): number {
    let x = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((c | 0) + 7, 1013904223)
    x = Math.imul(x ^ (x >>> 13), 1274126177)
    x ^= x >>> 16
    return (x >>> 0) / 4294967296
}

function parseHexRgb(hex?: string): RGB {
    if (!hex) return [138, 107, 255]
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
    return [138, 107, 255]
}

const mixRgb = (a: RGB, b: RGB, k: number): RGB => [
    Math.round(mix(a[0], b[0], k)),
    Math.round(mix(a[1], b[1], k)),
    Math.round(mix(a[2], b[2], k)),
]

interface HeatPalette {
    heat: [RGB, RGB, RGB, RGB]
    glow: RGB
    edge: RGB
    coreOff: RGB
}

function buildPaletteFromAccent(accentHex?: string): HeatPalette {
    const base = parseHexRgb(accentHex)
    // Rich dark smouldering base -> signature AI accent -> luminous hot tint -> white-hot tinted core
    const deep: RGB = [
        Math.max(12, Math.round(base[0] * 0.4)),
        Math.max(12, Math.round(base[1] * 0.36)),
        Math.max(16, Math.round(base[2] * 0.44)),
    ]
    const warmTint = mixRgb(base, [255, 255, 255], 0.46)
    const whiteHot = mixRgb(base, [255, 255, 255], 0.88)
    const coreOff: RGB = [
        Math.max(10, Math.round(base[0] * 0.14)),
        Math.max(10, Math.round(base[1] * 0.13)),
        Math.max(14, Math.round(base[2] * 0.17)),
    ]
    return {
        heat: [deep, base, warmTint, whiteHot],
        glow: base,
        edge: warmTint,
        coreOff,
    }
}

function hexOf(c: RGB): string {
    return '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')
}

function magnet(raw: number): number {
    const n = Math.round(raw)
    const d = raw - n
    return n + Math.sign(d) * 0.5 * Math.pow(Math.abs(d) * 2, 1.9)
}

const INSET = 18
const THUMB_R = 17
const PITCH = 5
const CELL = 3
const ROWS = 5
const MARGIN_X = 18
const MARGIN_Y = 26
const MAX_STEP = THINK_LEVELS.length - 1

export type ThinkLevelScaleProps = {
    value: ThinkLevelId
    onChange: (level: ThinkLevelId) => void
    accentColor?: string
}

export function ThinkLevelScale({ value, onChange, accentColor }: ThinkLevelScaleProps) {
    const reduced = !!useReducedMotion()
    const sliderId = useId()
    const initialIdx = Math.max(
        0,
        THINK_LEVELS.findIndex((l) => l.id === value),
    )

    const plateRef = useRef<HTMLDivElement>(null)
    const trackRef = useRef<HTMLDivElement>(null)
    const thumbRef = useRef<HTMLDivElement>(null)
    const hitRef = useRef<HTMLDivElement>(null)
    const recRef = useRef<HTMLButtonElement>(null)
    const dotRef = useRef<HTMLSpanElement>(null)
    const levelNameRef = useRef<HTMLSpanElement>(null)
    const labelsWrapRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)

    const valueRef = useRef(value)
    const onChangeRef = useRef(onChange)
    const reducedRef = useRef(reduced)
    const targetPaletteRef = useRef<HeatPalette>(buildPaletteFromAccent(accentColor))

    valueRef.current = value
    onChangeRef.current = onChange
    reducedRef.current = reduced
    targetPaletteRef.current = buildPaletteFromAccent(accentColor)

    const actionsRef = useRef<{
        setStep: (i: number, dur?: number, ease?: (k: number) => number) => void
        toRecommended: () => void
        syncStepExternal: (i: number) => void
    } | null>(null)

    // Sync external value changes smoothly
    useEffect(() => {
        const idx = THINK_LEVELS.findIndex((l) => l.id === value)
        if (idx >= 0) {
            actionsRef.current?.syncStepExternal(idx)
        }
    }, [value])

    useLayoutEffect(() => {
        const plate = plateRef.current
        const track = trackRef.current
        const thumb = thumbRef.current
        const hit = hitRef.current
        const rec = recRef.current
        const dot = dotRef.current
        const levelName = levelNameRef.current
        const labelsWrap = labelsWrapRef.current
        const canvas = canvasRef.current
        if (!plate || !track || !thumb || !hit || !labelsWrap || !canvas) return

        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const labelButtons = Array.from(labelsWrap.querySelectorAll<HTMLButtonElement>('button'))
        const nowSec = () => performance.now() / 1000

        // Current morphed palette
        const initPal = targetPaletteRef.current
        const curPal: HeatPalette = {
            heat: [
                [...initPal.heat[0]],
                [...initPal.heat[1]],
                [...initPal.heat[2]],
                [...initPal.heat[3]],
            ],
            glow: [...initPal.glow],
            edge: [...initPal.edge],
            coreOff: [...initPal.coreOff],
        }

        // State machine
        const S = {
            step: initialIdx,
            tw: { a: initialIdx, b: initialIdx, t0: -100, d: 0.01, ease: outCubic as (k: number) => number },
            drag: null as null | {
                passive: boolean
                hitType: 'thumb' | 'track' | `step${number}` | 'rec' | null
                onThumb: boolean
                grab: number
                moved: boolean
                x0: number
                y0: number
                from: number
                tStart: number
                pos: number
            },
            hover: null as string | null,
            press: false,
            lastTap: null as null | { t: number; x: number; y: number },
            tBurst: -100,
            kHover: { from: 0, to: 0, t0: -100 },
            kPress: { from: 0, to: 0, t0: -100 },
        }

        const G = {
            trackW: 240,
            trackH: 30,
            span: 240 - INSET * 2,
            cols: 40,
            cx0: 0,
            cy0: 0,
            pr: 1,
        }

        const stepX = (i: number) => INSET + (i * G.span) / MAX_STEP
        const posFromX = (x: number) => clamp(((x - INSET) / Math.max(1, G.span)) * MAX_STEP, 0, MAX_STEP)

        const fadeVal = (f: { from: number; to: number; t0: number }, now: number) =>
            reducedRef.current ? f.to : mix(f.from, f.to, outCubic(clamp((now - f.t0) / 0.16)))

        const syncFades = (now: number) => {
            const aim = (f: { from: number; to: number; t0: number }, to: number) => {
                if (f.to === to) return
                f.from = fadeVal(f, now)
                f.to = to
                f.t0 = now
            }
            aim(S.kHover, S.hover === 'thumb' ? 1 : 0)
            aim(S.kPress, S.press ? 1 : 0)
        }

        const posAt = (now: number) => {
            if (S.drag && S.drag.moved) {
                return mix(S.drag.from, S.drag.pos, outCubic(clamp((now - S.drag.tStart) / 0.12)))
            }
            if (reducedRef.current) return S.tw.b
            return clamp(mix(S.tw.a, S.tw.b, S.tw.ease(clamp((now - S.tw.t0) / S.tw.d))), 0, MAX_STEP)
        }

        const commit = (i: number, now: number, emit = true) => {
            if (i === S.step) return
            if (i === MAX_STEP) S.tBurst = now
            S.step = i
            if (emit) {
                const opt = THINK_LEVELS[i]
                if (opt && opt.id !== valueRef.current) {
                    onChangeRef.current(opt.id)
                }
            }
        }

        const setStep = (i: number, now: number, dur = 0.42, ease: (k: number) => number = outBack, emit = true) => {
            const clamped = clamp(Math.round(i), 0, MAX_STEP)
            S.tw = { a: posAt(now), b: clamped, t0: now, d: dur, ease }
            commit(clamped, now, emit)
        }

        actionsRef.current = {
            setStep: (i, dur = 0.42, ease = outBack) => setStep(i, nowSec(), dur, ease, true),
            toRecommended: () => setStep(RECOMMENDED_INDEX, nowSec(), 0.52, outCubic, true),
            syncStepExternal: (i) => {
                if (i !== S.step && !S.drag) {
                    setStep(i, nowSec(), 0.36, outCubic, false)
                }
            },
        }

        const measure = () => {
            const tw = track.offsetWidth || 240
            const th = track.offsetHeight || 30
            G.trackW = tw
            G.trackH = th
            G.span = Math.max(40, tw - INSET * 2)
            G.cols = Math.floor((tw - 10 + (PITCH - CELL)) / PITCH)
            G.cx0 = Math.round((tw - (G.cols * PITCH - (PITCH - CELL))) / 2)
            G.cy0 = Math.round((th - (ROWS * PITCH - (PITCH - CELL))) / 2)

            labelButtons.forEach((btn, i) => {
                const bw = btn.offsetWidth || 32
                const cx = stepX(i)
                const left = i === 0 ? Math.max(0, cx - bw / 2) : i === MAX_STEP ? Math.min(tw - bw, cx - bw / 2) : cx - bw / 2
                btn.style.left = `${Math.round(left)}px`
                const tick = btn.querySelector<HTMLElement>('[data-tick]')
                if (tick) {
                    tick.style.left = `${Math.round(cx - left)}px`
                }
            })

            const pr = clamp(window.devicePixelRatio || 1, 1, 3)
            G.pr = pr
            canvas.style.left = `${-MARGIN_X}px`
            canvas.style.top = `${-MARGIN_Y}px`
            canvas.style.width = `${tw + MARGIN_X * 2}px`
            canvas.style.height = `${th + MARGIN_Y * 2}px`
            canvas.width = Math.round((tw + MARGIN_X * 2) * pr)
            canvas.height = Math.round((th + MARGIN_Y * 2) * pr)
        }

        measure()
        const ro = new ResizeObserver(measure)
        ro.observe(track)

        const heatRGB = (h: number): RGB => {
            const H = curPal.heat
            const v = clamp(h, 0, 1.1)
            let a: RGB
            let b: RGB
            let k: number
            if (v < 0.4) {
                a = H[0]
                b = H[1]
                k = v / 0.4
            } else if (v < 0.78) {
                a = H[1]
                b = H[2]
                k = (v - 0.4) / 0.38
            } else {
                a = H[2]
                b = H[3]
                k = clamp((v - 0.78) / 0.3)
            }
            return [Math.round(mix(a[0], b[0], k)), Math.round(mix(a[1], b[1], k)), Math.round(mix(a[2], b[2], k))]
        }

        const heatFill = (h: number, alphaMul: number) => {
            const c = heatRGB(h)
            ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`
            ctx.globalAlpha = clamp(0.28 + h * 1.45, 0.28, 1) * alphaMul
        }

        const glowCircle = (x: number, y: number, r: number, c: RGB, a: number) => {
            if (a <= 0.003) return
            const g = ctx.createRadialGradient(x, y, 0, x, y, r)
            g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${a})`)
            g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`)
            ctx.globalAlpha = 1
            ctx.fillStyle = g
            ctx.fillRect(x - r, y - r, r * 2, r * 2)
        }

        const pxSnap = (x: number, y: number, h: number, alpha: number) => {
            const sx = G.cx0 + Math.round((x - G.cx0) / PITCH) * PITCH
            const sy = G.cy0 + Math.round((y - G.cy0) / PITCH) * PITCH
            heatFill(h, alpha)
            ctx.fillRect(sx, sy, CELL, CELL)
        }

        // Pointer interaction on track + thumb hit zone
        const localTrackX = (e: PointerEvent) => {
            const r = track.getBoundingClientRect()
            const k = (track.offsetWidth || r.width) / Math.max(1, r.width)
            return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
        }

        const onHitDown = (e: PointerEvent) => {
            if (e.button > 0) return
            e.preventDefault()
            e.stopPropagation()
            try {
                hit.setPointerCapture(e.pointerId)
            } catch {
                /* optional */
            }
            thumb.focus({ preventScroll: true })
            const now = nowSec()
            const p = localTrackX(e)
            const curTx = stepX(posAt(now))
            const onThumb = Math.abs(p.x - curTx) <= THUMB_R + 6
            const curPos = posAt(now)
            S.drag = {
                passive: false,
                hitType: onThumb ? 'thumb' : 'track',
                onThumb,
                grab: onThumb ? p.x - curTx : 0,
                moved: false,
                x0: p.x,
                y0: p.y,
                from: curPos,
                tStart: now,
                pos: curPos,
            }
            S.hover = onThumb ? 'thumb' : 'track'
            S.press = true
            syncFades(now)
        }

        const onHitMove = (e: PointerEvent) => {
            const now = nowSec()
            const p = localTrackX(e)
            const d = S.drag
            if (d && !d.passive) {
                if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) > 3.5) {
                    d.moved = true
                    d.from = posAt(now)
                    d.tStart = now
                    S.lastTap = null
                }
                if (d.moved) {
                    const raw = posFromX(p.x - d.grab)
                    d.pos = magnet(raw)
                    commit(Math.round(raw), now, true)
                }
                S.hover = 'thumb'
            } else {
                const curTx = stepX(posAt(now))
                S.hover = Math.abs(p.x - curTx) <= THUMB_R + 5 ? 'thumb' : 'track'
            }
            syncFades(now)
        }

        const onHitUp = (e: PointerEvent) => {
            const now = nowSec()
            const p = localTrackX(e)
            const d = S.drag
            S.drag = null
            S.press = false
            syncFades(now)
            if (!d) return
            if (d.moved) {
                S.tw = {
                    a: mix(d.from, d.pos, outCubic(clamp((now - d.tStart) / 0.12))),
                    b: S.step,
                    t0: now,
                    d: 0.24,
                    ease: outCubic,
                }
                return
            }
            const lt = S.lastTap
            if (lt && now - lt.t < 0.38 && Math.hypot(p.x - lt.x, p.y - lt.y) < 28) {
                S.lastTap = null
                setStep(RECOMMENDED_INDEX, now, 0.52, outCubic, true)
                return
            }
            if (!d.onThumb) {
                setStep(posFromX(p.x), now, 0.42, outBack, true)
            }
            S.lastTap = { t: now, x: p.x, y: p.y }
        }

        const onHitLeave = () => {
            if (!S.drag) {
                S.hover = null
                syncFades(nowSec())
            }
        }

        hit.addEventListener('pointerdown', onHitDown)
        hit.addEventListener('pointermove', onHitMove)
        hit.addEventListener('pointerup', onHitUp)
        hit.addEventListener('pointercancel', onHitUp)
        hit.addEventListener('pointerleave', onHitLeave)

        let lastFrameTs: number | null = null
        let rafId = 0

        const renderFrame = (ts: number) => {
            const now = ts / 1000
            const dt = lastFrameTs === null ? 1 / 60 : Math.min(0.05, Math.max(0, now - lastFrameTs))
            lastFrameTs = now

            // Smoothly morph heat palette to the active AI accent
            const target = targetPaletteRef.current
            const cRate = reducedRef.current ? 1 : Math.min(1, dt * 11)
            for (let s = 0; s < 4; s++) {
                curPal.heat[s][0] += (target.heat[s][0] - curPal.heat[s][0]) * cRate
                curPal.heat[s][1] += (target.heat[s][1] - curPal.heat[s][1]) * cRate
                curPal.heat[s][2] += (target.heat[s][2] - curPal.heat[s][2]) * cRate
            }
            for (let k = 0; k < 3; k++) {
                curPal.glow[k] += (target.glow[k] - curPal.glow[k]) * cRate
                curPal.edge[k] += (target.edge[k] - curPal.edge[k]) * cRate
                curPal.coreOff[k] += (target.coreOff[k] - curPal.coreOff[k]) * cRate
            }

            const pos = posAt(now)
            const L = pos / MAX_STEP
            const tx = stepX(pos)
            const cy = G.trackH / 2
            const hot = Math.pow(clamp((pos - 0.3) / (MAX_STEP - 0.3)), 1.2)
            const spill = smooth(MAX_STEP - 0.85, MAX_STEP, pos)
            const vt = reducedRef.current ? 0 : now

            // DOM updates: plate CSS accent lighting + handle position + active label
            const deepRounded = curPal.heat[0].map((v) => Math.round(v)).join(' ')
            const edgeRounded = curPal.edge.map((v) => Math.round(v)).join(' ')
            const hotcRounded = curPal.heat[3].map((v) => Math.round(v)).join(' ')
            plate.style.setProperty('--tl-deep', deepRounded)
            plate.style.setProperty('--tl-edge', edgeRounded)
            plate.style.setProperty('--tl-hotc', hotcRounded)
            plate.style.setProperty('--tl-hot', hot.toFixed(3))

            const dc = heatRGB(0.32 + 0.78 * L)
            const dotRgb = `rgb(${dc[0]},${dc[1]},${dc[2]})`
            if (dot) {
                dot.style.backgroundColor = dotRgb
                dot.style.boxShadow = `0 0 ${Math.round(7 + 6 * hot)}px ${dotRgb}`
            }
            if (rec) {
                rec.style.setProperty('--rec-dot', `rgb(${Math.round(curPal.edge[0])},${Math.round(curPal.edge[1])},${Math.round(curPal.edge[2])})`)
            }
            if (levelName) {
                const opt = THINK_LEVELS[S.step]
                if (opt && levelName.textContent !== opt.name) {
                    levelName.textContent = opt.name
                }
            }

            thumb.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`
            thumb.setAttribute('aria-valuenow', String(S.step))
            thumb.setAttribute(
                'aria-valuetext',
                `${THINK_LEVELS[S.step]?.name ?? ''}${S.step === RECOMMENDED_INDEX ? ', recommended' : ''}`,
            )

            hit.style.cursor = S.drag && !S.drag.passive ? 'grabbing' : S.hover === 'thumb' ? 'grab' : 'pointer'

            labelButtons.forEach((b, i) => {
                const isOn = i === S.step
                b.dataset.on = isOn ? 'true' : 'false'
                b.style.color = isOn ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.46)'
                const tickEl = b.querySelector<HTMLElement>('[data-tick]')
                if (tickEl) {
                    tickEl.style.backgroundColor = isOn
                        ? `rgb(${Math.round(curPal.edge[0])},${Math.round(curPal.edge[1])},${Math.round(curPal.edge[2])})`
                        : 'rgba(255,255,255,0.22)'
                }
            })

            // Canvas 2D: pixels, glow, spill, burst, handle & core
            const pr = G.pr
            ctx.setTransform(pr, 0, 0, pr, MARGIN_X * pr, MARGIN_Y * pr)
            ctx.globalCompositeOperation = 'source-over'
            ctx.globalAlpha = 1
            ctx.clearRect(-MARGIN_X, -MARGIN_Y, G.trackW + MARGIN_X * 2, G.trackH + MARGIN_Y * 2)

            const half = CELL / 2
            const D = clamp(0.08 + 1.15 * L)
            const fillW = Math.max(1, tx)

            // 1. Unlit track pixels
            ctx.fillStyle = 'rgba(255,255,255,0.14)'
            ctx.globalAlpha = 1
            for (let c = 0; c < G.cols; c++) {
                const x = G.cx0 + c * PITCH
                for (let r = 0; r < ROWS; r++) {
                    ctx.fillRect(x, G.cy0 + r * PITCH, CELL, CELL)
                }
            }

            // 2. Soft additive glow under lit pixels
            ctx.globalCompositeOperation = 'lighter'
            if (L > 0.02) {
                for (let x = 12; x < tx; x += 26) {
                    const a = 0.2 * L * L * (0.35 + (0.65 * x) / fillW)
                    glowCircle(x, cy, 28 + 10 * spill, curPal.glow, a)
                }
            }
            glowCircle(tx, cy, 26 + 38 * L + 16 * spill, heatRGB(0.35 + 0.52 * L), 0.12 + 0.44 * L * L)
            ctx.globalCompositeOperation = 'source-over'

            // 3. Lit pixels inside track + Marathon overflow above & below track edges
            const tq = Math.floor(vt * 9)
            for (let c = 0; c < G.cols; c++) {
                const x = G.cx0 + c * PITCH
                const cx = x + half
                if (cx >= tx) break
                const dx = cx - tx
                const xr = clamp(cx / fillW)
                const dens = D + (1 - D) * 0.35 * xr * xr
                const base =
                    (0.22 + 0.95 * L) * (0.55 + 0.45 * Math.pow(xr, 1.4)) +
                    0.07 * Math.sin(cx * 0.09 - TAU * 1.2 * vt) +
                    0.32 * L * Math.max(0, 1 + dx / 36)

                for (let r = -2; r < ROWS + 2; r++) {
                    const y = G.cy0 + r * PITCH
                    if (r >= 0 && r < ROWS) {
                        if (hash(c, r, 1) >= dens) continue
                        const fl = Math.sin((TAU * (4 + Math.floor(hash(c, r, 2) * 18)) * vt) / 10 + hash(c, r, 3) * TAU)
                        heatFill(base + 0.1 * fl - 0.05 * Math.abs(r - 2), 1)
                        ctx.fillRect(x, y, CELL, CELL)
                    } else if (spill > 0.005) {
                        const dist = r < 0 ? -r : r - (ROWS - 1)
                        const q = hash(c, r, 40 + tq)
                        if (q < spill * (0.58 - 0.18 * dist) * (0.35 + 0.65 * xr)) {
                            heatFill(1.05 - dist * 0.22 - q * 0.55, spill)
                            ctx.fillRect(x, y, CELL, CELL)
                        }
                    }
                }
            }

            // 4. Flying Marathon sparks & radial burst
            if (spill > 0.005) {
                for (let i = 0; i < 90; i++) {
                    if (hash(i, 1, 9) >= spill) continue
                    const period = 0.75 + 1.25 * hash(i, 2, 9)
                    const a = ((vt + hash(i, 3, 9) * period) / period) % 1
                    const age = a * period
                    const x0 = mix(6, tx + 8, Math.pow(hash(i, 4, 9), 0.55))
                    const up = hash(i, 5, 9) < 0.5
                    const v = 22 + 54 * hash(i, 6, 9)
                    const sy = (up ? 0 : G.trackH) + (up ? -1 : 1) * v * age * (1 - 0.35 * a)
                    const sx = x0 + (hash(i, 7, 9) - 0.5) * 42 * age
                    pxSnap(sx, sy, 1.08 - 0.85 * a, spill * Math.pow(1 - a, 1.25))
                }
            }

            const tb = now - S.tBurst
            if (!reducedRef.current && tb >= 0 && tb < 0.85) {
                const a = tb / 0.85
                for (let i = 0; i < 42; i++) {
                    const ang = hash(i, 1, 11) * TAU
                    const d = (45 + 130 * hash(i, 2, 11)) * tb * (1 - 0.45 * a)
                    pxSnap(tx + Math.cos(ang) * d, cy + Math.sin(ang) * d * 0.75, 1.1 - 0.7 * a, Math.pow(1 - a, 1.4))
                }
            }

            // 5. Handle disc + lit rim + pixel core drawn directly on canvas above the track pixels
            const kh = fadeVal(S.kHover, now)
            const kp = fadeVal(S.kPress, now)
            const R = THUMB_R * (1 - 0.07 * kp)
            const halo = Math.max(4 * kh, 6 * kp)
            if (halo > 0.05) {
                ctx.globalAlpha = 1
                ctx.fillStyle = `rgba(255,255,255,${Math.max(0.05 * kh, 0.07 * kp)})`
                ctx.beginPath()
                ctx.arc(tx, cy, R + halo, 0, TAU)
                ctx.fill()
            }

            ctx.save()
            ctx.globalAlpha = 1
            ctx.shadowColor = 'rgba(0,0,0,0.65)'
            ctx.shadowBlur = mix(14, 8, kp) * pr
            ctx.shadowOffsetY = mix(6, 3, kp) * pr
            ctx.fillStyle = '#070709'
            ctx.beginPath()
            ctx.arc(tx, cy, R, 0, TAU)
            ctx.fill()
            ctx.restore()

            // Handle internal glow
            ctx.save()
            ctx.beginPath()
            ctx.arc(tx, cy, R, 0, TAU)
            ctx.clip()
            ctx.globalCompositeOperation = 'lighter'
            glowCircle(tx, cy, 26 + 34 * L + 16 * spill, heatRGB(0.38 + 0.52 * L), 0.14 + 0.46 * L * L)
            ctx.restore()

            // Lit rim: white top -> hot AI accent bottom
            const hc = curPal.heat[3]
            const rimGrad = ctx.createLinearGradient(0, cy - R, 0, cy + R)
            rimGrad.addColorStop(0, `rgba(255,255,255,${(0.24 + 0.2 * kh + 0.14 * kp).toFixed(3)})`)
            rimGrad.addColorStop(0.45, `rgba(255,255,255,${(0.06 + 0.05 * kh).toFixed(3)})`)
            rimGrad.addColorStop(
                1,
                `rgba(${Math.round(hc[0])},${Math.round(hc[1])},${Math.round(hc[2])},${(0.24 + hot * (0.56 + 0.1 * kp)).toFixed(3)})`,
            )
            ctx.globalAlpha = 1
            ctx.strokeStyle = rimGrad
            ctx.lineWidth = 1.35
            ctx.beginPath()
            ctx.arc(tx, cy, R + 0.4, 0, TAU)
            ctx.stroke()

            if (thumb === document.activeElement && thumb.matches(':focus-visible')) {
                ctx.strokeStyle = hexOf(curPal.heat[2])
                ctx.lineWidth = 1.75
                ctx.beginPath()
                ctx.arc(tx, cy, THUMB_R + 4, 0, TAU)
                ctx.stroke()
            }

            // Handle pixel core matrix
            const Lc = 0.22 + 0.78 * L
            const pressBoost = 0.1 * kp
            for (let i = -2; i <= 2; i++) {
                for (let j = -2; j <= 2; j++) {
                    const dist = Math.hypot(i, j)
                    if (dist > 2.65) continue
                    const fl = Math.sin((TAU * (5 + Math.floor(hash(i, j, 5) * 20)) * vt) / 10 + hash(i, j, 6) * TAU)
                    const h = Lc * (1.28 - (0.9 - 0.56 * L) * (dist / 2.65)) + (0.1 - 0.05 * L) * fl + pressBoost
                    const pxX = Math.round(tx) + i * 4 - 1.5
                    const pxY = cy + j * 4 - 1.5
                    if (h < 0.15) {
                        ctx.fillStyle = `rgb(${Math.round(curPal.coreOff[0])},${Math.round(curPal.coreOff[1])},${Math.round(curPal.coreOff[2])})`
                        ctx.globalAlpha = 1
                    } else {
                        heatFill(h, 1)
                    }
                    ctx.fillRect(pxX, pxY, 3, 3)
                }
            }
            ctx.globalAlpha = 1

            rafId = window.requestAnimationFrame(renderFrame)
        }

        rafId = window.requestAnimationFrame(renderFrame)
        return () => {
            window.cancelAnimationFrame(rafId)
            ro.disconnect()
            hit.removeEventListener('pointerdown', onHitDown)
            hit.removeEventListener('pointermove', onHitMove)
            hit.removeEventListener('pointerup', onHitUp)
            hit.removeEventListener('pointercancel', onHitUp)
            hit.removeEventListener('pointerleave', onHitLeave)
            actionsRef.current = null
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleThumbKeyDown = (e: React.KeyboardEvent) => {
        const curIdx = THINK_LEVELS.findIndex((l) => l.id === value)
        let nextIdx = curIdx
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') nextIdx = curIdx + 1
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') nextIdx = curIdx - 1
        else if (e.key === 'Home') nextIdx = 0
        else if (e.key === 'End') nextIdx = MAX_STEP
        else return

        e.preventDefault()
        e.stopPropagation()
        actionsRef.current?.setStep(nextIdx, 0.34, outBack)
    }

    return (
        <div
            ref={plateRef}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            data-slot="think-level-scale"
            style={{
                backgroundColor: '#121215',
                backgroundImage: [
                    'radial-gradient(65% 75% at 0% 80%, rgb(var(--tl-edge, 190 168 255) / calc(0.18 * (0.35 + 0.65 * var(--tl-hot, 0.25)))), transparent 65%)',
                    'radial-gradient(65% 75% at 100% 80%, rgb(var(--tl-edge, 190 168 255) / calc(0.18 * (0.35 + 0.65 * var(--tl-hot, 0.25)))), transparent 65%)',
                    'radial-gradient(120% 70% at 50% 118%, rgb(var(--tl-hotc, 245 240 255) / calc(0.32 * (0.3 + 0.7 * var(--tl-hot, 0.25)))) 0%, rgb(var(--tl-edge, 190 168 255) / calc(0.34 * (0.3 + 0.7 * var(--tl-hot, 0.25)))) 26%, rgb(var(--tl-deep, 70 40 200) / calc(0.35 * (0.3 + 0.7 * var(--tl-hot, 0.25)))) 52%, transparent 78%)',
                ].join(', '),
                boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgb(var(--tl-edge, 190 168 255) / calc(0.18 + 0.4 * var(--tl-hot, 0.25))), inset 0 0 0 1px rgba(255,255,255,0.07)',
            }}
            className="relative mt-1.5 rounded-[14px] px-3 pt-2.5 pb-2.5 select-none"
        >
            {/* Header Row: Reasoning Level Indicator + Recommended Reset Chip */}
            <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                    <span
                        ref={dotRef}
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-[2px] transition-colors"
                    />
                    <span className="text-[11px] font-medium text-white/55">Reasoning</span>
                    <span className="text-[11px] text-white/25">·</span>
                    <span ref={levelNameRef} className="text-[11.5px] font-semibold text-white/95">
                        {THINK_LEVELS[initialIdx]?.name}
                    </span>
                </div>

                <button
                    ref={recRef}
                    type="button"
                    onClick={() => actionsRef.current?.toRecommended()}
                    aria-label="Reset to Balanced (recommended)"
                    className="inline-flex h-[19px] cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.08] px-2 text-[9.5px] font-medium tracking-[0.07em] text-white/90 uppercase shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] transition-colors hover:bg-white/[0.15] focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:outline-none"
                >
                    <span
                        aria-hidden="true"
                        style={{
                            backgroundColor: 'var(--rec-dot, #ffffff)',
                            boxShadow: '0 0 6px var(--rec-dot, #ffffff)',
                        }}
                        className="size-[4.5px] rounded-[1px]"
                    />
                    <span>Recommended</span>
                </button>
            </div>

            {/* Recessed Pixel-Grid Track + Handle + Overflow Canvas */}
            <div className="relative">
                <div
                    ref={trackRef}
                    className="relative h-[30px] w-full rounded-[10px] bg-[#050505]/75 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1),inset_0_1px_0_rgba(255,255,255,0.06)]"
                >
                    <div
                        ref={thumbRef}
                        id={sliderId}
                        role="slider"
                        tabIndex={0}
                        aria-label="Thinking level"
                        aria-orientation="horizontal"
                        aria-valuemin={0}
                        aria-valuemax={MAX_STEP}
                        aria-valuenow={initialIdx}
                        onKeyDown={handleThumbKeyDown}
                        style={{ left: 0, top: -3, marginLeft: -18, width: 36, height: 36 }}
                        className="absolute rounded-full outline-none will-change-transform"
                    />
                </div>

                <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute z-[3]" />

                <div
                    ref={hitRef}
                    style={{ left: -6, right: -6, top: -6, height: 42 }}
                    className="absolute z-[4] touch-none"
                />
            </div>

            {/* Step Labels */}
            <div ref={labelsWrapRef} className="relative mt-1.5 h-4 w-full">
                {THINK_LEVELS.map((lvl, idx) => (
                    <button
                        key={lvl.id}
                        type="button"
                        tabIndex={-1}
                        onClick={() => actionsRef.current?.setStep(idx, 0.42, outBack)}
                        className="absolute top-0 h-4 cursor-pointer px-0.5 text-[10.5px] leading-4 font-medium whitespace-nowrap transition-colors focus:outline-none"
                    >
                        <span
                            data-tick
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-1 h-[3px] w-px -translate-x-1/2 transition-colors"
                        />
                        {lvl.name}
                    </button>
                ))}
            </div>
        </div>
    )
}
