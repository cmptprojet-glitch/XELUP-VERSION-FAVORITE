'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
    BookOpenCheck,
    BookOpenText,
    CalendarClock,
    CalendarPlus,
    CheckSquare,
    ChevronLeft,
    ChevronRight,
    FilePlus2,
    HelpCircle,
    Layers,
    ListOrdered,
    PenLine,
    Presentation,
    Timer,
} from 'lucide-react'
import { type ColorThemeMode } from '../types/themeMode'

export type SuggestionId =
    | 'preparer-tache'
    | 'planifier-seance'
    | 'lancer-timer'
    | 'flashcards'
    | 'creer-fiche'
    | 'resoudre-pas-a-pas'
    | 'fiche'
    | 'quiz'
    | 'dissertation'
    | 'expliquer-detail'

export interface ChatSuggestionItem {
    id: SuggestionId
    label: string
    promptPrefix: string
    attachmentFallbackPrompt: string
    icon: React.ReactNode
}

export const CHAT_SUGGESTIONS: ChatSuggestionItem[] = [
    {
        id: 'preparer-tache',
        label: 'Créer une tâche',
        promptPrefix:
            'Prépare et ajoute directement dans mes Tâches un plan de révision structuré avec priorité pour : ',
        attachmentFallbackPrompt:
            'Crée directement dans mes Tâches les exercices et révisions nécessaires à partir du document ci-joint.',
        icon: <CheckSquare className="size-3.5 shrink-0" />,
    },
    {
        id: 'planifier-seance',
        label: 'Planifier créneau',
        promptPrefix:
            'Planifie et ajoute directement dans mon Emploi du temps une séance de révision adaptée pour : ',
        attachmentFallbackPrompt:
            'Ajoute un créneau adapté dans mon Emploi du temps pour travailler ce document.',
        icon: <CalendarPlus className="size-3.5 shrink-0" />,
    },
    {
        id: 'lancer-timer',
        label: 'Chrono révision',
        promptPrefix:
            'Configure et démarre mon chronomètre de révision (25 min ou durée adaptée) sur : ',
        attachmentFallbackPrompt:
            'Lance une session de chronomètre de 25 min pour réviser ce document.',
        icon: <Timer className="size-3.5 shrink-0" />,
    },
    {
        id: 'flashcards',
        label: 'Flashcards',
        promptPrefix:
            'Génère et enregistre une série de flashcards recto / verso optimisées pour la mémorisation active sur : ',
        attachmentFallbackPrompt:
            'Génère et enregistre une série de flashcards recto / verso pour mémoriser efficacement le document ci-joint.',
        icon: <Layers className="size-3.5 shrink-0" />,
    },
    {
        id: 'creer-fiche',
        label: 'Créer une fiche',
        promptPrefix:
            'Crée une fiche de révision complète, claire et structurée (notions clés, formules, exemples et pièges à éviter) sur : ',
        attachmentFallbackPrompt:
            'Crée une fiche de révision complète, claire et structurée à partir du document ci-joint.',
        icon: <FilePlus2 className="size-3.5 shrink-0" />,
    },
    {
        id: 'resoudre-pas-a-pas',
        label: 'Résoudre pas à pas',
        promptPrefix:
            'Résous ce problème pas à pas en expliquant chaque étape du raisonnement de manière claire et pédagogique : ',
        attachmentFallbackPrompt:
            'Résous pas à pas l’exercice ou le problème présent dans le document ci-joint en détaillant chaque étape.',
        icon: <ListOrdered className="size-3.5 shrink-0" />,
    },
    {
        id: 'fiche',
        label: 'Résumé',
        promptPrefix:
            'Fais-moi un résumé synthétique allant à l’essentiel (définitions, points clés à retenir, plan rapide) sur : ',
        attachmentFallbackPrompt:
            'Fais-moi un résumé synthétique allant à l’essentiel à partir du document ci-joint.',
        icon: <BookOpenText className="size-3.5 shrink-0" />,
    },
    {
        id: 'quiz',
        label: 'Quiz',
        promptPrefix:
            'Génère un quiz de 10 questions variées (QCM et questions courtes) avec les réponses et explications regroupées à la fin sur : ',
        attachmentFallbackPrompt:
            'Génère un quiz de 10 questions avec corrigé détaillé à la fin basé sur le document ci-joint.',
        icon: <HelpCircle className="size-3.5 shrink-0" />,
    },
    {
        id: 'dissertation',
        label: 'Dissertation',
        promptPrefix:
            'Propose une problématique pertinente, un plan détaillé structuré et une rédaction complète avec transitions soignées sur le sujet : ',
        attachmentFallbackPrompt:
            'Élabore une problématique, un plan détaillé et une dissertation structurée en t’appuyant sur le document ci-joint.',
        icon: <PenLine className="size-3.5 shrink-0" />,
    },
    {
        id: 'expliquer-detail',
        label: 'Expliquer en détail',
        promptPrefix:
            'Explique-moi en détail avec les formules et schémas scientifiques adaptés (définition, mécanisme, analogie et exemple pas à pas) : ',
        attachmentFallbackPrompt:
            'Explique en détail avec les formules et schémas scientifiques adaptés le contenu du document ci-joint (définition, mécanisme, analogie, exemple pas à pas).',
        icon: <Presentation className="size-3.5 shrink-0" />,
    },
]

type SuggestionGroupId = 'organisation' | 'apprentissage' | 'redaction'

type BarEntry =
    | { kind: 'item'; id: SuggestionId }
    | {
          kind: 'group'
          id: SuggestionGroupId
          label: string
          icon: React.ReactNode
          itemIds: SuggestionId[]
      }

const BAR_ENTRIES: BarEntry[] = [
    {
        kind: 'group',
        id: 'organisation',
        label: 'Organisation',
        icon: <CalendarClock className="size-3.5 shrink-0" />,
        itemIds: ['preparer-tache', 'planifier-seance', 'lancer-timer'],
    },
    {
        kind: 'group',
        id: 'apprentissage',
        label: 'Apprentissage',
        icon: <BookOpenCheck className="size-3.5 shrink-0" />,
        itemIds: ['flashcards', 'creer-fiche', 'fiche', 'quiz'],
    },
    {
        kind: 'group',
        id: 'redaction',
        label: 'Méthode & Rédaction',
        icon: <PenLine className="size-3.5 shrink-0" />,
        itemIds: ['resoudre-pas-a-pas', 'dissertation', 'expliquer-detail'],
    },
]

const ACCORDION_EASE = [0.22, 1, 0.36, 1] as const

interface ChatSuggestionsBarProps {
    activeSuggestionId: SuggestionId | null
    accentRgb: string
    glowBurst?: boolean
    disabled?: boolean
    collapsed?: boolean
    themeMode?: ColorThemeMode
    onSelect: (item: ChatSuggestionItem) => void
}

export function ChatSuggestionsBar({
    activeSuggestionId,
    accentRgb,
    glowBurst = false,
    disabled = false,
    collapsed = false,
    themeMode = 'dark',
    onSelect,
}: ChatSuggestionsBarProps) {
    const isLight = themeMode === 'light'
    const scrollerRef = useRef<HTMLDivElement>(null)
    const contentRef = useRef<HTMLDivElement>(null)
    const [canScrollLeft, setCanScrollLeft] = useState(false)
    const [canScrollRight, setCanScrollRight] = useState(false)
    const [openGroupId, setOpenGroupId] = useState<SuggestionGroupId | null>(null)

    const suggestionsById = useMemo(() => {
        const map = new Map<SuggestionId, ChatSuggestionItem>()
        for (const item of CHAT_SUGGESTIONS) {
            map.set(item.id, item)
        }
        return map
    }, [])

    const updateScrollEdges = useCallback(() => {
        const el = scrollerRef.current
        if (!el) return
        setCanScrollLeft(el.scrollLeft > 4)
        setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    }, [])

    useEffect(() => {
        const raf = requestAnimationFrame(updateScrollEdges)
        const el = scrollerRef.current
        const inner = contentRef.current
        if (!el) return () => cancelAnimationFrame(raf)
        const ro = new ResizeObserver(updateScrollEdges)
        ro.observe(el)
        if (inner) ro.observe(inner)
        const settleTimer = window.setTimeout(updateScrollEdges, 360)
        return () => {
            cancelAnimationFrame(raf)
            window.clearTimeout(settleTimer)
            ro.disconnect()
        }
    }, [updateScrollEdges, collapsed, openGroupId])

    const scrollByStep = (direction: -1 | 1) => {
        const el = scrollerRef.current
        if (!el) return
        el.scrollBy({ left: direction * 210, behavior: 'smooth' })
    }

    const toggleGroup = (groupId: SuggestionGroupId) => {
        setOpenGroupId((prev) => (prev === groupId ? null : groupId))
    }

    const renderSuggestionChip = (
        item: ChatSuggestionItem,
        insideGroup = false
    ) => {
        const isActive = activeSuggestionId === item.id
        return (
            <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(item)}
                style={
                    isActive
                        ? {
                              borderColor: `rgba(${accentRgb}, 0.65)`,
                              backgroundColor: isLight
                                  ? `rgba(${accentRgb}, 0.14)`
                                  : `rgba(${accentRgb}, 0.2)`,
                              boxShadow: `0 0 16px -4px rgba(${accentRgb}, 0.42)`,
                          }
                        : insideGroup
                          ? undefined
                          : {
                                borderColor: glowBurst
                                    ? `rgba(${accentRgb}, 0.58)`
                                    : `rgba(${accentRgb}, ${isLight ? 0.38 : 0.42})`,
                                boxShadow: isLight
                                    ? glowBurst
                                        ? `0 6px 18px -8px rgba(18,20,26,0.16), 0 0 14px -5px rgba(${accentRgb}, 0.28)`
                                        : `0 4px 14px -8px rgba(18,20,26,0.12)`
                                    : glowBurst
                                      ? `0 6px 20px -8px rgba(0,0,0,0.75), 0 0 16px -5px rgba(${accentRgb}, 0.34)`
                                      : `0 4px 16px -8px rgba(0,0,0,0.7)`,
                            }
                }
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 ${
                    insideGroup ? 'h-6' : 'h-8'
                } ${
                    insideGroup
                        ? isLight
                            ? 'border-black/[0.08] bg-black/[0.03] text-[#12141a]/85 hover:border-black/20 hover:bg-black/[0.06] hover:text-[#12141a] focus-visible:ring-black/20'
                            : 'border-white/[0.1] bg-white/[0.04] text-white/85 hover:border-white/25 hover:bg-white/[0.09] hover:text-white focus-visible:ring-white/25'
                        : isLight
                          ? 'bg-white/95 text-[#12141a]/90 backdrop-blur-md hover:bg-white hover:text-[#12141a] focus-visible:ring-black/20'
                          : 'bg-[#161618]/92 text-white/88 backdrop-blur-md hover:bg-[#1e1e22] hover:text-white focus-visible:ring-white/25'
                }`}
            >
                <span
                    style={
                        isActive ? { color: `rgb(${accentRgb})` } : undefined
                    }
                    className={
                        isActive
                            ? 'transition-colors'
                            : isLight
                              ? 'text-[#12141a]/60'
                              : 'text-white/60'
                    }
                >
                    {item.icon}
                </span>
                <span>{item.label}</span>
            </button>
        )
    }

    return (
        <nav
            aria-label="Suggestions rapides"
            aria-hidden={collapsed || undefined}
            className={`relative flex w-full items-center bg-transparent transition-all duration-200 ${
                collapsed
                    ? 'pointer-events-none mb-0 max-h-0 overflow-hidden py-0 opacity-0'
                    : 'mb-2.5 max-h-14 py-0.5 opacity-100'
            }`}
        >
            {canScrollLeft && (
                <button
                    type="button"
                    onClick={() => scrollByStep(-1)}
                    aria-label="Défiler les suggestions vers la gauche"
                    style={{
                        borderColor: `rgba(${accentRgb}, ${isLight ? 0.34 : 0.38})`,
                    }}
                    className={`relative z-20 mr-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                        isLight
                            ? 'bg-white/95 text-[#12141a]/80 hover:bg-white hover:text-[#12141a] focus-visible:ring-black/20'
                            : 'bg-[#161618]/92 text-white/80 hover:bg-[#222226] hover:text-white focus-visible:ring-white/25'
                    }`}
                >
                    <ChevronLeft className="size-3.5" />
                </button>
            )}

            <div
                ref={scrollerRef}
                onScroll={updateScrollEdges}
                onWheel={(e) => {
                    const el = scrollerRef.current
                    if (!el) return
                    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                        e.preventDefault()
                        el.scrollLeft += e.deltaY
                    }
                }}
                className="no-scrollbar relative z-10 flex w-full flex-nowrap items-center gap-2 overflow-x-auto scroll-smooth px-0.5 py-0.5"
            >
                <div
                    ref={contentRef}
                    className="flex flex-nowrap items-center gap-2"
                >
                    {BAR_ENTRIES.map((entry) => {
                        if (entry.kind === 'item') {
                            const item = suggestionsById.get(entry.id)
                            return item ? renderSuggestionChip(item, false) : null
                        }

                        const isOpen = openGroupId === entry.id
                        const hasActiveChild =
                            activeSuggestionId !== null &&
                            entry.itemIds.includes(activeSuggestionId)
                        const groupItems = entry.itemIds
                            .map((id) => suggestionsById.get(id))
                            .filter((x): x is ChatSuggestionItem => Boolean(x))

                        return (
                            <motion.div
                                key={entry.id}
                                role="group"
                                aria-label={entry.label}
                                style={{
                                    borderColor: isOpen
                                        ? `rgba(${accentRgb}, ${isLight ? 0.48 : 0.52})`
                                        : hasActiveChild
                                          ? `rgba(${accentRgb}, 0.72)`
                                          : glowBurst
                                            ? `rgba(${accentRgb}, 0.58)`
                                            : `rgba(${accentRgb}, ${isLight ? 0.38 : 0.42})`,
                                    backgroundColor:
                                        !isOpen && hasActiveChild
                                            ? isLight
                                                ? `rgba(${accentRgb}, 0.14)`
                                                : `rgba(${accentRgb}, 0.2)`
                                            : undefined,
                                    boxShadow: isLight
                                        ? isOpen || hasActiveChild || glowBurst
                                            ? `0 6px 18px -8px rgba(18,20,26,0.14), 0 0 14px -5px rgba(${accentRgb}, 0.26)`
                                            : `0 4px 14px -8px rgba(18,20,26,0.12)`
                                        : isOpen || hasActiveChild || glowBurst
                                          ? `0 6px 20px -8px rgba(0,0,0,0.75), 0 0 16px -5px rgba(${accentRgb}, 0.32)`
                                          : `0 4px 16px -8px rgba(0,0,0,0.7)`,
                                }}
                                className={`inline-flex h-8 shrink-0 flex-nowrap items-center overflow-hidden rounded-full border p-[3px] backdrop-blur-md transition-[border-color,box-shadow,background-color] duration-300 ${
                                    isLight
                                        ? 'bg-white/95'
                                        : isOpen
                                          ? 'bg-[#161618]/95'
                                          : 'bg-[#161618]/92'
                                }`}
                            >
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() => toggleGroup(entry.id)}
                                    className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 ${
                                        isOpen
                                            ? isLight
                                                ? 'bg-black/[0.06] text-[#12141a] hover:bg-black/[0.1] focus-visible:ring-black/20'
                                                : 'bg-white/[0.1] text-white hover:bg-white/[0.16] focus-visible:ring-white/25'
                                            : isLight
                                              ? 'text-[#12141a]/92 hover:bg-black/[0.04] hover:text-[#12141a] focus-visible:ring-black/20'
                                              : 'text-white/90 hover:bg-white/[0.06] hover:text-white focus-visible:ring-white/25'
                                    }`}
                                >
                                    <span
                                        style={{ color: `rgb(${accentRgb})` }}
                                        className="transition-colors"
                                    >
                                        {entry.icon}
                                    </span>
                                    <span>{entry.label}</span>
                                    <motion.span
                                        aria-hidden="true"
                                        animate={{ rotate: isOpen ? 180 : 0 }}
                                        transition={{
                                            duration: 0.28,
                                            ease: ACCORDION_EASE,
                                        }}
                                        className="inline-flex shrink-0 items-center justify-center opacity-70"
                                    >
                                        <ChevronRight className="size-3" />
                                    </motion.span>
                                </button>

                                <AnimatePresence initial={false}>
                                    {isOpen && (
                                        <motion.div
                                            key={`${entry.id}-items`}
                                            initial={{
                                                opacity: 0,
                                                width: 0,
                                                marginLeft: 0,
                                            }}
                                            animate={{
                                                opacity: 1,
                                                width: 'auto',
                                                marginLeft: 4,
                                            }}
                                            exit={{
                                                opacity: 0,
                                                width: 0,
                                                marginLeft: 0,
                                            }}
                                            transition={{
                                                width: {
                                                    duration: 0.34,
                                                    ease: ACCORDION_EASE,
                                                },
                                                marginLeft: {
                                                    duration: 0.28,
                                                    ease: ACCORDION_EASE,
                                                },
                                                opacity: {
                                                    duration: 0.22,
                                                    ease: 'easeOut',
                                                },
                                            }}
                                            onAnimationComplete={
                                                updateScrollEdges
                                            }
                                            className="flex flex-nowrap items-center gap-1 overflow-hidden pr-0.5"
                                        >
                                            {groupItems.map((item, idx) => (
                                                <motion.div
                                                    key={item.id}
                                                    initial={{
                                                        opacity: 0,
                                                        x: -6,
                                                    }}
                                                    animate={{
                                                        opacity: 1,
                                                        x: 0,
                                                    }}
                                                    exit={{
                                                        opacity: 0,
                                                        x: -4,
                                                    }}
                                                    transition={{
                                                        duration: 0.22,
                                                        delay: idx * 0.025,
                                                        ease: ACCORDION_EASE,
                                                    }}
                                                    className="shrink-0"
                                                >
                                                    {renderSuggestionChip(
                                                        item,
                                                        true
                                                    )}
                                                </motion.div>
                                            ))}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                        )
                    })}
                </div>
            </div>

            {canScrollRight && (
                <button
                    type="button"
                    onClick={() => scrollByStep(1)}
                    aria-label="Défiler les suggestions vers la droite"
                    style={{
                        borderColor: `rgba(${accentRgb}, ${isLight ? 0.34 : 0.38})`,
                    }}
                    className={`relative z-20 ml-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                        isLight
                            ? 'bg-white/95 text-[#12141a]/80 hover:bg-white hover:text-[#12141a] focus-visible:ring-black/20'
                            : 'bg-[#161618]/92 text-white/80 hover:bg-[#222226] hover:text-white focus-visible:ring-white/25'
                    }`}
                >
                    <ChevronRight className="size-3.5" />
                </button>
            )}
        </nav>
    )
}
