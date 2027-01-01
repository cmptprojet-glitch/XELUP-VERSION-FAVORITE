"use client"

import * as React from "react"
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react"
import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, ListTree } from "lucide-react"

import { cn } from "../lib/utils"

export type RailTocItem = {
  id: string
  label: string
  depth?: number
  color?: string
  pinned?: boolean
  role?: "user" | "assistant"
  parentId?: string
  defaultExpanded?: boolean
  onSelect?: () => void
}

const RAIL_X = 5
const LABEL_GAP = 14
const TRAVEL_SPRING = { stiffness: 140, damping: 26, mass: 0.6 }
const TURN_SPRING = { stiffness: 260, damping: 30 }
// rail length the plane must back up before it turns around, so scroll jitter can't flip it
const TURN_SLACK = 2

const PLANE = "M12 2 20.5 21 12 17.5 3.5 21z"
// the plane is narrower than a dot, so the rail and dots under it are cut away
const PLANE_HOLE = 4

const useIsoLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

type Point = { x: number; y: number }
type Segment = { d: string; color: string }
type Geometry = {
  nodes: Point[]
  d: string
  segments: Segment[]
  width: number
  height: number
}

function buildSegmentPath(from: Point, to: Point) {
  const points: Point[] = [from]
  if (from.x !== to.x) {
    const bend = (to.y - from.y) * 0.3
    points.push({ x: from.x, y: from.y + bend }, { x: to.x, y: to.y - bend })
  }
  points.push(to)
  return points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ")
}

function buildPath(nodes: Point[]) {
  const points: Point[] = [{ x: nodes[0].x, y: 0 }, nodes[0]]
  for (let i = 1; i < nodes.length; i++) {
    const from = nodes[i - 1]
    const to = nodes[i]
    if (from.x !== to.x) {
      const bend = (to.y - from.y) * 0.3
      points.push({ x: from.x, y: from.y + bend }, { x: to.x, y: to.y - bend })
    }
    points.push(to)
  }
  return points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ")
}

function buildSegments(nodes: Point[], items: RailTocItem[]): Segment[] {
  const segs: Segment[] = [
    {
      d: buildSegmentPath({ x: nodes[0].x, y: 0 }, nodes[0]),
      color: items[0]?.color ?? "var(--rail)",
    },
  ]
  for (let i = 1; i < nodes.length; i++) {
    segs.push({
      d: buildSegmentPath(nodes[i - 1], nodes[i]),
      color: items[i - 1]?.color ?? items[i]?.color ?? "var(--rail)",
    })
  }
  return segs
}

// the rail only ever runs downward, so y is monotonic along its length
function lengthAtY(path: SVGPathElement, total: number, y: number) {
  let lo = 0
  let hi = total
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (path.getPointAtLength(mid).y < y) lo = mid
    else hi = mid
  }
  return hi
}

export type RailTocProps = React.ComponentProps<"nav"> & {
  items: RailTocItem[]
  containerRef?: React.RefObject<HTMLElement | null>
  offset?: number
  indent?: number
  title?: string
}

const RailToc = ({
  className,
  items,
  containerRef,
  offset = 96,
  indent = 14,
  title = "Matières",
  ...props
}: RailTocProps) => {
  const reduceMotion = useReducedMotion()
  const maskId = `rail-toc-${React.useId().replace(/[^\w-]/g, "")}`

  const listRef = React.useRef<HTMLUListElement>(null)
  const rowRefs = React.useRef<(HTMLLIElement | null)[]>([])
  const pathRef = React.useRef<SVGPathElement>(null)
  const holeRefs = React.useRef<(SVGCircleElement | null)[]>([])

  const [geometry, setGeometry] = React.useState<Geometry>()
  const [reached, setReached] = React.useState(1)

  // Compute parent-child hierarchy from explicit parentId or item depth
  const { childrenMap, hasChildrenSet, initialExpanded } = React.useMemo(() => {
    const cMap = new Map<string, string[]>()
    const stack: { id: string; depth: number }[] = []
    const initExp = new Set<string>()
    for (const item of items) {
      const d = item.depth ?? 0
      let pid = item.parentId
      if (!pid) {
        while (stack.length > 0 && stack[stack.length - 1].depth >= d) {
          stack.pop()
        }
        if (stack.length > 0) pid = stack[stack.length - 1].id
      }
      if (pid) {
        const list = cMap.get(pid) ?? []
        list.push(item.id)
        cMap.set(pid, list)
      }
      if (item.defaultExpanded) initExp.add(item.id)
      stack.push({ id: item.id, depth: d })
    }
    const hc = new Set<string>()
    for (const [k, v] of cMap.entries()) {
      if (v.length > 0) hc.add(k)
    }
    return { childrenMap: cMap, hasChildrenSet: hc, initialExpanded: initExp }
  }, [items])

  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(
    () => new Set(initialExpanded),
  )

  const toggleExpand = React.useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const visibleItems = React.useMemo(() => {
    const result: RailTocItem[] = []
    const stack: { id: string; depth: number; visible: boolean }[] = []
    for (const item of items) {
      const d = item.depth ?? 0
      while (stack.length > 0 && stack[stack.length - 1].depth >= d) {
        stack.pop()
      }
      const parentVisible =
        stack.length === 0
          ? true
          : stack[stack.length - 1].visible &&
            expandedIds.has(stack[stack.length - 1].id)
      if (parentVisible) {
        result.push(item)
      }
      stack.push({ id: item.id, depth: d, visible: parentVisible })
    }
    return result
  }, [items, expandedIds])
  void childrenMap

  const lengths = React.useRef<number[]>([])
  const total = React.useRef(0)
  const placed = React.useRef(false)
  const pinned = React.useRef<number | null>(null)
  const userScrolled = React.useRef(false)
  const facing = React.useRef<1 | -1>(1)
  const turnFrom = React.useRef(0)

  const target = useMotionValue(0)
  const travel = useSpring(target, TRAVEL_SPRING)
  const distance = reduceMotion ? target : travel

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const heading = useMotionValue(180)
  const turn = useSpring(heading, TURN_SPRING)
  const filled = useMotionValue(0)
  const progressClipHeight = useTransform(y, (val) => Math.max(0, val + 12))

  const pose = React.useCallback(
    (l: number) => {
      const path = pathRef.current
      const length = total.current
      if (!path || !length) return
      const at = path.getPointAtLength(l)
      const behind = path.getPointAtLength(Math.max(0, l - 1))
      const ahead = path.getPointAtLength(Math.min(length, l + 1))
      x.set(at.x)
      holeRefs.current.forEach((hole) => {
        hole?.setAttribute("cx", `${at.x}`)
        hole?.setAttribute("cy", `${at.y}`)
      })
      y.set(at.y)
      // Find the nearest item at length `l` to apply directional tilt when chat roles are present
      let nearestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < lengths.current.length; i++) {
        const d = Math.abs(lengths.current[i] - l)
        if (d < bestDist) {
          bestDist = d
          nearestIdx = i
        }
      }
      const nearestRole = visibleItems[nearestIdx]?.role
      const baseAngle =
        (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI +
        90 +
        (facing.current < 0 ? 180 : 0)
      // Assistant turns point left (-90° / 270°); user turns point right (90°)
      const angle =
        nearestRole === "assistant"
          ? -90
          : nearestRole === "user"
            ? 90
            : baseAngle
      // unwrapped against the current heading so the turn spring takes the short way round
      const prev = heading.get()
      heading.set(angle + 360 * Math.round((prev - angle) / 360))
      filled.set(l / length)
      setReached(lengths.current.filter((n) => n <= l + 0.5).length)
    },
    [x, y, heading, filled, visibleItems],
  )

  useMotionValueEvent(distance, "change", pose)

  const aim = React.useCallback(
    (next: number) => {
      const from = turnFrom.current
      if ((next - from) * facing.current > 0) turnFrom.current = next
      else if (Math.abs(next - from) > TURN_SLACK) {
        facing.current = facing.current > 0 ? -1 : 1
        turnFrom.current = next
      }
      target.set(next)
    },
    [target],
  )

  const sync = React.useCallback(() => {
    const nodes = lengths.current
    if (!nodes.length) return

    // a clicked heading holds the plane until the reader scrolls, since headings near the end can't scroll up to the anchor
    if (pinned.current !== null) {
      aim(nodes[pinned.current] ?? nodes[0])
      return
    }

    const scroller = containerRef?.current
    const scrollTop = scroller ? scroller.scrollTop : window.scrollY
    const viewHeight = scroller ? scroller.clientHeight : window.innerHeight
    const scrollHeight = scroller
      ? scroller.scrollHeight
      : document.documentElement.scrollHeight
    const originTop = scroller ? scroller.getBoundingClientRect().top : 0

    // the anchor starts at the top edge and sweeps to the bottom near the end, so the first and last headings are both reachable
    const remaining = Math.max(0, scrollHeight - viewHeight - scrollTop)
    const line = Math.min(offset, scrollTop)
    const anchor = line + Math.max(0, viewHeight - line - remaining)

    const tops = visibleItems.map((item) => {
      const el = document.getElementById(item.id)
      return el ? el.getBoundingClientRect().top - originTop : Infinity
    })

    let index = -1
    for (let i = tops.length - 1; i >= 0; i--) {
      if (tops[i] <= anchor) {
        index = i
        break
      }
    }
    let next: number
    if (index === -1) next = nodes[0]
    else if (index === nodes.length - 1) next = nodes[index]
    else {
      const span = tops[index + 1] - tops[index]
      const progress = span > 0 ? (anchor - tops[index]) / span : 0
      next =
        nodes[index] +
        Math.min(1, Math.max(0, progress)) * (nodes[index + 1] - nodes[index])
    }

    aim(next)
    if (!placed.current) {
      placed.current = true
      travel.jump(next)
      pose(next)
      turn.jump(heading.get())
    }
  }, [containerRef, visibleItems, offset, aim, travel, turn, heading, pose])

  useIsoLayoutEffect(() => {
    const list = listRef.current
    if (!list || !visibleItems.length) {
      setGeometry(undefined)
      return
    }
    placed.current = false
    pinned.current = null
    rowRefs.current = rowRefs.current.slice(0, visibleItems.length)

    const measure = () => {
      const nodes = visibleItems.map((item, i) => {
        const row = rowRefs.current[i]
        return {
          x: RAIL_X + (item.depth ?? 0) * indent,
          y: row ? row.offsetTop + row.offsetHeight / 2 : 0,
        }
      })
      setGeometry({
        nodes,
        d: buildPath(nodes),
        segments: buildSegments(nodes, visibleItems),
        width: Math.max(...nodes.map((n) => n.x)) + RAIL_X + 4,
        height: list.offsetHeight,
      })
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(list)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [visibleItems, indent])

  useIsoLayoutEffect(() => {
    const path = pathRef.current
    if (!path || !geometry) return
    total.current = path.getTotalLength()
    lengths.current = geometry.nodes.map((n) =>
      lengthAtY(path, total.current, n.y),
    )
    sync()
    pose(distance.get())
  }, [geometry, sync, pose, distance])

  React.useEffect(() => {
    const scroller = containerRef?.current ?? window
    const onIntent = () => {
      userScrolled.current = true
    }
    const onScroll = () => {
      if (pinned.current !== null && userScrolled.current) pinned.current = null
      sync()
    }
    scroller.addEventListener("scroll", onScroll, { passive: true })
    scroller.addEventListener("wheel", onIntent, { passive: true })
    scroller.addEventListener("touchstart", onIntent, { passive: true })
    scroller.addEventListener("pointerdown", onIntent)
    window.addEventListener("keydown", onIntent)
    window.addEventListener("resize", sync)
    return () => {
      scroller.removeEventListener("scroll", onScroll)
      scroller.removeEventListener("wheel", onIntent)
      scroller.removeEventListener("touchstart", onIntent)
      scroller.removeEventListener("pointerdown", onIntent)
      window.removeEventListener("keydown", onIntent)
      window.removeEventListener("resize", sync)
    }
  }, [containerRef, sync])

  const select = (index: number) => {
    const targetItem = visibleItems[index]
    if (!targetItem) return
    const el = document.getElementById(targetItem.id)
    if (!el) {
      targetItem.onSelect?.()
      return
    }
    pinned.current = index
    userScrolled.current = false
    sync()
    const scroller = containerRef?.current
    const top = scroller
      ? el.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      : el.getBoundingClientRect().top + window.scrollY
    const behavior = reduceMotion ? "auto" : "smooth"
    ;(scroller ?? window).scrollTo({ top: Math.max(0, top - offset), behavior })
  }

  const active = Math.min(visibleItems.length - 1, Math.max(0, reached - 1))
  const activeColor = visibleItems[active]?.color ?? "var(--rail)"
  const railColor =
    "[--rail:color-mix(in_oklab,var(--foreground)_45%,var(--background))]"

  if (!visibleItems.length) return null

  return (
    <nav
      data-slot="rail-toc"
      aria-label={title}
      className={cn("w-max max-w-[196px] text-xs", railColor, className)}
      {...props}
    >
      <p
        data-slot="rail-toc-title"
        className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--foreground-muted)]"
      >
        <svg
          viewBox="0 0 16 16"
          className="-ml-0.5 h-3 w-3 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M2 4h12M2 8h8M2 12h10" />
        </svg>
        <span className="truncate">{title}</span>
      </p>

      <ul ref={listRef} data-slot="rail-toc-list" className="relative space-y-0.5">
        {geometry && (
          <svg
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={geometry.width}
            height={geometry.height}
            aria-hidden
          >
            <defs>
              <linearGradient
                id={`${maskId}-fade`}
                gradientUnits="userSpaceOnUse"
                x1={0}
                y1={0}
                x2={0}
                y2={Math.max(4, geometry.nodes[0].y - 4)}
              >
                <stop offset="0" stopColor="black" />
                <stop offset="1" stopColor="white" />
              </linearGradient>
              <mask
                id={maskId}
                maskUnits="userSpaceOnUse"
                x={-8}
                y={-8}
                width={geometry.width + 16}
                height={geometry.height + 16}
              >
                <rect
                  x={-8}
                  y={-8}
                  width={geometry.width + 16}
                  height={geometry.height + 16}
                  fill={`url(#${maskId}-fade)`}
                />
                {geometry.nodes.map((node, i) => (
                  <circle key={i} cx={node.x} cy={node.y} r={4} fill="black" />
                ))}
                <circle
                  ref={(el) => {
                    holeRefs.current[0] = el
                  }}
                  r={PLANE_HOLE}
                  fill="black"
                />
              </mask>
              <mask
                id={`${maskId}-nodes`}
                maskUnits="userSpaceOnUse"
                x={-8}
                y={-8}
                width={geometry.width + 16}
                height={geometry.height + 16}
              >
                <rect
                  x={-8}
                  y={-8}
                  width={geometry.width + 16}
                  height={geometry.height + 16}
                  fill="white"
                />
                <circle
                  ref={(el) => {
                    holeRefs.current[1] = el
                  }}
                  r={PLANE_HOLE}
                  fill="black"
                />
              </mask>
              <clipPath id={`${maskId}-progress-clip`}>
                <motion.rect
                  x={-16}
                  y={-8}
                  width={geometry.width + 32}
                  style={{ height: progressClipHeight }}
                />
              </clipPath>
            </defs>

            {/* Invisible master geometry path for physics & heading math */}
            <path ref={pathRef} d={geometry.d} fill="none" stroke="none" />

            <g mask={`url(#${maskId})`}>
              {/* Subject-colored dotted background rail segments */}
              {geometry.segments.map((seg, idx) => (
                <path
                  key={`dot-${idx}`}
                  d={seg.d}
                  fill="none"
                  stroke={seg.color}
                  strokeOpacity={0.48}
                  strokeWidth="1.4"
                  strokeDasharray="2 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {/* Active solid trail clipped cleanly to the plane's current Y */}
              <g clipPath={`url(#${maskId}-progress-clip)`}>
                {geometry.segments.map((seg, idx) => (
                  <path
                    key={`fill-${idx}`}
                    d={seg.d}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            </g>

            <g mask={`url(#${maskId}-nodes)`}>
              {geometry.nodes.map((node, i) => {
                const covered = i < reached
                const isPinned = Boolean(visibleItems[i]?.pinned)
                const nodeColor = isPinned
                  ? "#fbbf24"
                  : visibleItems[i]?.color ?? "var(--rail)"
                return (
                  <g key={visibleItems[i]?.id ?? i}>
                    {isPinned && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={5.5}
                        fill="rgba(251, 191, 36, 0.24)"
                        stroke="rgba(251, 191, 36, 0.72)"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isPinned ? 3.8 : 3.25}
                      strokeWidth="1.4"
                      fill={isPinned || covered ? nodeColor : "transparent"}
                      stroke={nodeColor}
                      strokeOpacity={isPinned || covered ? 1 : 0.6}
                      className="transition-[fill,stroke,stroke-opacity] duration-200"
                    />
                  </g>
                )
              })}
            </g>
          </svg>
        )}

        {geometry && (
          <motion.div
            data-slot="rail-toc-plane"
            className="pointer-events-none absolute left-0 top-0 -ml-2 -mt-2 h-4 w-4 transition-colors duration-200 [filter:drop-shadow(0_0_2px_rgb(0_0_0/0.35))]"
            style={{
              x,
              y,
              rotate: reduceMotion ? heading : turn,
              color: activeColor,
            }}
            aria-hidden
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 overflow-visible">
              <path
                d={PLANE}
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        )}

        {visibleItems.map((item, i) => {
          const isActive = i === active
          const isPinned = Boolean(item.pinned)
          const expandable = hasChildrenSet.has(item.id)
          const isExpanded = expandedIds.has(item.id)
          return (
            <li
              key={item.id}
              ref={(el) => {
                rowRefs.current[i] = el
              }}
              className="flex items-center gap-0.5"
            >
              <button
                type="button"
                onClick={() => select(i)}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 max-w-[164px] cursor-pointer items-center gap-1.5 rounded-md py-1 pr-1 text-left text-[12.5px] leading-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20",
                  isPinned
                    ? "bg-amber-400/18 font-semibold ring-1 ring-amber-400/45 shadow-[0_0_12px_-3px_rgba(251,191,36,0.45)]"
                    : isActive
                      ? "font-semibold"
                      : "font-medium opacity-75 hover:opacity-100",
                )}
                style={{
                  paddingLeft: RAIL_X + (item.depth ?? 0) * indent + LABEL_GAP,
                  color: isPinned
                    ? "#f59e0b"
                    : item.color ?? "var(--foreground)",
                }}
              >
                {item.role === "assistant" && (
                  <ArrowLeft
                    aria-label="Assistant"
                    className={cn(
                      "size-3 shrink-0 transition-transform",
                      isActive ? "opacity-100 -translate-x-0.5" : "opacity-65",
                    )}
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.role === "user" && (
                  <ArrowRight
                    aria-label="Utilisateur"
                    className={cn(
                      "size-3 shrink-0 transition-transform",
                      isActive ? "opacity-100 translate-x-0.5" : "opacity-65",
                    )}
                  />
                )}
                {isPinned && (
                  <span
                    aria-label="Épinglée"
                    className="inline-block size-1.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]"
                  />
                )}
              </button>
              {expandable && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleExpand(item.id)
                  }}
                  aria-expanded={isExpanded}
                  aria-label={
                    isExpanded
                      ? `Réduire ${item.label}`
                      : `Déplier ${item.label}`
                  }
                  className="grid size-5 shrink-0 cursor-pointer place-items-center rounded text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
                >
                  {isExpanded ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export type CollapsibleRailTocProps = {
  items: RailTocItem[]
  containerRef?: React.RefObject<HTMLElement | null>
  offset?: number
  indent?: number
  title?: string
  accentHex?: string
  defaultOpen?: boolean
  headerLeading?: React.ReactNode
  className?: string
}

export function CollapsibleRailToc({
  items,
  containerRef,
  offset = 24,
  indent = 14,
  title = "Matières",
  accentHex,
  defaultOpen = false,
  headerLeading,
  className,
}: CollapsibleRailTocProps) {
  const [open, setOpen] = React.useState(defaultOpen)

  if (items.length === 0 && !headerLeading) return null

  return (
    <div
      className={cn(
        "pointer-events-none absolute top-4 right-3 bottom-4 z-20 hidden flex-col items-end justify-start lg:flex",
        className,
      )}
    >
      <div className="pointer-events-auto flex items-center gap-2">
        {headerLeading}
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-label={
              open
                ? `Réduire la barre ${title}`
                : `Déplier la barre ${title}`
            }
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-2.5 text-[12px] font-semibold text-[var(--foreground)] shadow-md backdrop-blur-md transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
          >
            {open ? (
              <ChevronRight className="size-3.5 text-[var(--foreground-faint)]" />
            ) : (
              <ChevronLeft className="size-3.5 text-[var(--foreground-faint)]" />
            )}
            <ListTree
              className="size-3.5 shrink-0"
              style={accentHex ? { color: accentHex } : undefined}
            />
            <span className="whitespace-nowrap">{title}</span>
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="rail-toc-panel"
            initial={{ opacity: 0, x: 16, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.96 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
            className="pointer-events-auto no-scrollbar mt-2.5 max-h-[62vh] overflow-y-auto rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface)]/82 px-4 py-3.5 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors hover:bg-[var(--surface)]/95"
          >
            <RailToc
              items={items}
              containerRef={containerRef}
              offset={offset}
              indent={indent}
              title={title}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export { RailToc }
export default RailToc
