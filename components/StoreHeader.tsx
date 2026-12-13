// components/StoreHeader.tsx
'use client'

import React, { useState, useMemo, useEffect, createContext, useContext, memo } from 'react'
import { Search, ShoppingBag, X, ShoppingCart, ArrowRight, Receipt, ChevronRight, ChevronLeft, UserCircle, Sparkles, Menu, Flame, Zap, Utensils, LayoutGrid, ShieldCheck, Truck, Award, Headset, Clock, RefreshCcw, CreditCard, ThumbsUp, Package, Star, Lock, SearchX } from 'lucide-react'
import Image from 'next/image'
import { AnimatePresence, motion } from 'framer-motion'
import { getOptimizedUrl } from '@/utils/cdn'
import { normalizeThemeConfig } from '@/utils/themeAdapter'
import { evaluateStoreHours } from '@/utils/storeHours'

interface StoreHeaderProps {
    layoutStyle: 'classic' | 'minimal' | 'dense_search' | 'brutalist' | 'pill_nav' | 'modular_tech' | 'restaurant_flow';
    store: any;
    products?: any[]; // 🚀 Fallback determinista para miniaturas de categorías
    promotions?: any[]; // 🚀 NECESARIO PARA BENTO GRID
    activeRate: number;
    isEur: boolean;
    search: string;
    setSearch: (s: string) => void;
    categories: string[];
    selectedCategory: string;
    setSelectedCategory: (c: string) => void;
    isBoutiqueMode: boolean;
    exitBoutiqueMode: () => void;
    currentUser: any;
    orderHistory: any[];
    hasItems: boolean;
    totalItems: number;
    cartControls: any;
    setIsAuthModalOpen: (b: boolean) => void;
    setIsHistoryModalOpen: (b: boolean) => void;
    setIsRateModalOpen: (b: boolean) => void;
    isStickyVisible: boolean;
    categoryScrollRef: any;
    handleCategoryScroll: any;
    dynamicMask: string;
    scrollCategories: (dir: 'left' | 'right') => void;
    onProfileClick: () => void;
}

const CategoryPill = ({
    label,
    active,
    onClick,
    isMinimal = false,
    isPillNav = false
}: {
    label: string;
    active: boolean;
    onClick: () => void;
    isMinimal?: boolean;
    isPillNav?: boolean;
}) => (
    <button
        onClick={onClick}
        className={`px-5 py-2 md:px-6 md:py-2 text-[11px] md:text-xs tracking-wide transition-all duration-300 active:scale-95 whitespace-nowrap cursor-pointer
        ${isMinimal
                ? (active
                    ? 'font-semibold text-[var(--store-text-main)] border-b-2 border-[var(--store-text-main)]'
                    : 'font-medium text-[var(--store-surface-text)] border-b-2 border-transparent hover:text-[var(--store-text-main)]')
                : isPillNav
                    ? (active
                        ? 'font-semibold bg-[var(--store-primary)] text-[var(--store-primary-text)] border border-[var(--store-primary)] rounded-[var(--radius-btn)] shadow-xs'
                        : 'font-medium bg-[var(--store-surface)] text-[var(--store-surface-text)] border border-[var(--store-border)] rounded-[var(--radius-btn)] shadow-xs hover:text-[var(--store-text-main)] hover:border-[var(--store-primary)]/50 hover:bg-[var(--store-bg)]')
                    : (active
                        ? 'font-semibold bg-[var(--store-primary)] text-[var(--store-primary-text)] border-[length:var(--border-width-ui)] border-[var(--store-primary)] rounded-[var(--radius-btn)] shadow-[var(--shadow-ui)]'
                        : 'font-medium bg-[var(--store-surface)] text-[var(--store-text-main)] border-[length:var(--border-width-ui)] border-[var(--store-border)] rounded-[var(--radius-btn)] shadow-[var(--shadow-ui)] hover:border-[var(--store-primary)]/50')
            }`}
    >
        {label}
    </button>
);

const StoreScheduleBadge = ({ storeHours, storeType }: { storeHours: any, storeType?: string }) => {
    // 🔒 ESCUDO ESTRICTO DE DOMINIO: Si no es restaurante, jamás se muestra
    if (storeType !== 'restaurant') return null;

    const scheduleStatus = evaluateStoreHours(storeHours);

    return (
        <div
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] transition-colors shadow-[var(--shadow-ui)] text-[9px] sm:text-[10px] font-bold shrink-0"
            style={{
                backgroundColor: scheduleStatus.isOpen
                    ? 'color-mix(in srgb, #10b981 12%, var(--store-surface))'
                    : 'color-mix(in srgb, #f43f5e 12%, var(--store-surface))',
                borderColor: scheduleStatus.isOpen
                    ? 'color-mix(in srgb, #10b981 35%, var(--store-border))'
                    : 'color-mix(in srgb, #f43f5e 35%, var(--store-border))',
                color: 'var(--store-text-main)'
            }}
        >
            <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: scheduleStatus.isOpen ? '#10b981' : '#f43f5e' }}
            />
            <span className="leading-none">{scheduleStatus.statusLabel}</span>
            <span className="text-[var(--store-surface-text)] font-medium leading-none">
                • {scheduleStatus.detailLabel}
            </span>
        </div>
    );
};
const RestaurantScheduleBanner = ({ storeHours, storeType }: { storeHours: any, storeType: string }) => {
    if (storeType !== 'restaurant') return null;
    const scheduleStatus = evaluateStoreHours(storeHours);

    return (
        <div
            className="w-full py-1.5 px-4 flex items-center justify-center text-center border-b transition-colors"
            style={{
                backgroundColor: scheduleStatus.isOpen
                    ? 'color-mix(in srgb, #10b981 8%, var(--store-bg))'
                    : 'color-mix(in srgb, #f43f5e 10%, var(--store-bg))',
                borderColor: scheduleStatus.isOpen
                    ? 'color-mix(in srgb, #10b981 20%, var(--store-border))'
                    : 'color-mix(in srgb, #f43f5e 25%, var(--store-border))',
                color: 'var(--store-text-main)'
            }}
        >
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold tracking-tight">
                <span
                    className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                    style={{ backgroundColor: scheduleStatus.isOpen ? '#10b981' : '#f43f5e' }}
                />
                <span>
                    {scheduleStatus.isOpen ? 'Cocina en servicio' : 'Local fuera de servicio'}
                </span>
                <span className="text-[var(--store-surface-text)] font-normal">
                    — {scheduleStatus.detailLabel}
                </span>
            </div>
        </div>
    );
};

const TrustIcon = ({ name, className }: { name: string, className?: string }) => {
    switch (name) {
        case 'Truck': return <Truck className={className} />;
        case 'ShieldCheck': return <ShieldCheck className={className} />;
        case 'Award': return <Award className={className} />;
        case 'Headset': return <Headset className={className} />;
        case 'Clock': return <Clock className={className} />;
        case 'RefreshCcw': return <RefreshCcw className={className} />;
        case 'CreditCard': return <CreditCard className={className} />;
        case 'ThumbsUp': return <ThumbsUp className={className} />;
        case 'Zap': return <Zap className={className} />;
        case 'Package': return <Package className={className} />;
        case 'Star': return <Star className={className} />;
        case 'Lock': return <Lock className={className} />;
        default: return <ShieldCheck className={className} />;
    }
};

// 💎 COMPONENTE AISLADO: PLACEHOLDER EDITORIAL VIVO (Rota categorías reales de la tienda sin ruido visual)
const LivingSearchPlaceholder = memo(({
    storeName,
    categories,
    isHidden,
    isMono = false
}: {
    storeName?: string;
    categories: string[];
    isHidden: boolean;
    isMono?: boolean;
}) => {
    const [phraseIdx, setPhraseIdx] = useState(0);

    const phrases = useMemo(() => {
        const base = storeName ? `Buscar en ${storeName}...` : 'Buscar en el catálogo...';
        const validCats = (categories || [])
            .filter((c) => c && c !== 'Todos')
            .slice(0, 4)
            .map((c) => `Buscar en ${c}...`);
        return [base, ...validCats];
    }, [storeName, categories]);

    useEffect(() => {
        if (isHidden || phrases.length <= 1) return;
        const interval = setInterval(() => {
            setPhraseIdx((prev) => (prev + 1) % phrases.length);
        }, 3200);
        return () => clearInterval(interval);
    }, [isHidden, phrases.length]);

    if (isHidden) return null;

    const currentPhrase = phrases[phraseIdx % phrases.length];

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-y-0 left-10 right-9 flex items-center overflow-hidden"
        >
            <AnimatePresence mode="wait">
                <motion.span
                    key={currentPhrase}
                    initial={{ y: 9, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -9, opacity: 0 }}
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    className={`truncate text-[var(--store-surface-text)] ${isMono
                            ? 'font-mono text-[11px] uppercase tracking-[0.14em] font-medium'
                            : 'text-xs md:text-[13px] font-normal tracking-wide'
                        }`}
                >
                    {currentPhrase}
                </motion.span>
            </AnimatePresence>
        </div>
    );
});
LivingSearchPlaceholder.displayName = 'LivingSearchPlaceholder';

// ============================================================================
// 🧠 MOTOR DE BÚSQUEDA FONÉTICO HISPANO + TOLERANCIA A ERRORES DE TECLEO O(N)
// ============================================================================
const stripAccents = (str: string): string =>
    (str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

const toSpanishPhonetic = (raw: string): string => {
    let s = stripAccents(raw);
    s = s
        .replace(/h/g, '')               // h muda: almoada -> almohada
        .replace(/qu/g, 'k')             // qu -> k: makillaje -> maquillaje
        .replace(/c([ei])/g, 's$1')      // ce/ci -> se/si: seramica -> ceramica
        .replace(/c/g, 'k')              // ca/co/cu -> ka/ko/ku
        .replace(/z/g, 's')              // z -> s: sapatos -> zapatos
        .replace(/v/g, 'b')              // v -> b: bestido -> vestido
        .replace(/ll/g, 'y')             // ll -> y: cabeyo -> cabello
        .replace(/g([ei])/g, 'j$1')      // ge/gi -> je/ji
        .replace(/n([bp])/g, 'm$1')      // nb/np -> mb/mp: conbo -> combo
        .replace(/([a-z])\1+/g, '$1');   // colapsar letras dobles: rr -> r, ss -> s

    // Unificar plurales simples al final de cada palabra (> 3 letras)
    return s
        .split(/\s+/)
        .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
        .join(' ');
};

// Distancia Damerau-Levenshtein acotada (incluye transposición de teclas adyacentes)
const boundedEditDistance = (a: string, b: string, maxDist: number): number => {
    const lenA = a.length;
    const lenB = b.length;
    if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;

    const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
        new Array(lenB + 1).fill(0)
    );
    for (let i = 0; i <= lenA; i++) dp[i][0] = i;
    for (let j = 0; j <= lenB; j++) dp[0][j] = j;

    for (let i = 1; i <= lenA; i++) {
        let rowMin = maxDist + 1;
        for (let j = 1; j <= lenB; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let val = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                val = Math.min(val, dp[i - 2][j - 2] + 1);
            }
            dp[i][j] = val;
            if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDist) return maxDist + 1;
    }
    return dp[lenA][lenB];
};

export function smartSearchProducts(products: any[], rawQuery: string): any[] {
    if (!products || !Array.isArray(products)) return [];
    const cleanQ = stripAccents(rawQuery);
    if (!cleanQ) return products;

    const queryTokens = cleanQ.split(/\s+/).filter(Boolean);
    const phoneticTokens = queryTokens.map(toSpanishPhonetic);

    const getStock = (item: any): number => {
        if (Array.isArray(item.product_variants) && item.product_variants.length > 0) {
            return item.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0);
        }
        return Number(item.stock || 0);
    };

    const scored: { product: any; score: number; hasStock: boolean }[] = [];

    for (const product of products) {
        const rawTarget = `${product.name || ''} ${product.category || ''} ${product.description || ''}`;
        const normTarget = stripAccents(rawTarget);
        const phonTarget = toSpanishPhonetic(rawTarget);

        const normWords = normTarget.split(/[^a-z0-9]+/).filter(Boolean);
        const phonWords = phonTarget.split(/[^a-z0-9]+/).filter(Boolean);

        let totalScore = 0;
        let allTokensMatched = true;

        for (let t = 0; t < queryTokens.length; t++) {
            const qTok = queryTokens[t];
            const pTok = phoneticTokens[t];
            let tokenScore = 0;

            // Nivel 1: Coincidencia exacta o de subcadena directa
            if (normTarget.includes(qTok)) {
                tokenScore = 100;
            }
            // Nivel 2: Coincidencia fonética hispana ("sapatos" -> "zapatos", "conbo" -> "combo")
            else if (pTok.length >= 2 && phonTarget.includes(pTok)) {
                tokenScore = 88;
            }
            // Nivel 3: Tolerancia a errores de escritura / letras omitidas o invertidas
            else if (qTok.length >= 3) {
                const maxAllowedDist = qTok.length >= 7 ? 2 : 1;

                for (let w = 0; w < normWords.length; w++) {
                    const nw = normWords[w];
                    const pw = phonWords[w] || nw;

                    // Comparación sobre prefijo si el usuario aún está escribiendo la palabra
                    const nwSlice = nw.length > qTok.length + 1 ? nw.slice(0, qTok.length + 1) : nw;
                    const pwSlice = pw.length > pTok.length + 1 ? pw.slice(0, pTok.length + 1) : pw;

                    if (
                        boundedEditDistance(qTok, nw, maxAllowedDist) <= maxAllowedDist ||
                        boundedEditDistance(qTok, nwSlice, maxAllowedDist) <= maxAllowedDist ||
                        boundedEditDistance(pTok, pw, maxAllowedDist) <= maxAllowedDist ||
                        boundedEditDistance(pTok, pwSlice, maxAllowedDist) <= maxAllowedDist
                    ) {
                        tokenScore = 70;
                        break;
                    }
                }
            }

            if (tokenScore === 0) {
                allTokensMatched = false;
                break;
            }
            totalScore += tokenScore;
        }

        if (allTokensMatched && totalScore > 0) {
            const hasStock = getStock(product) > 0;
            scored.push({
                product,
                score: totalScore + (hasStock ? 15 : 0),
                hasStock
            });
        }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.map((item) => item.product);
}

// 🚀 COMPONENTE AISLADO: BUSCADOR PREDICTIVO EDITORIAL (Con Fonética, Stock y Guía de Categorías si hay 0 resultados)
const LiveSearchPopover = memo(({
    search,
    products,
    activeRate,
    isFocused,
    setIsFocused,
    setSearch,
    categories = [],
    categoryImages = {},
    setSelectedCategory
}: any) => {
    const { previewResults, totalMatches, suggestedCategories, suggestedFeatured } = useMemo(() => {
        if (!isFocused || !search.trim() || !products) {
            return { previewResults: [], totalMatches: 0, suggestedCategories: [], suggestedFeatured: [] };
        }

        const matched = smartSearchProducts(products, search);

        // Si no hay coincidencias, preparamos categorías con foto y destacados para guiar al usuario
        let fallbackCats: { name: string; image: string | null; count: number }[] = [];
        let fallbackProds: any[] = [];

        if (matched.length === 0) {
            const validCats = (categories || []).filter((c: string) => c && c !== 'Todos');
            fallbackCats = validCats
                .map((catName: string) => {
                    const count = products.filter(
                        (p: any) => p.category?.trim().toLowerCase() === catName.trim().toLowerCase()
                    ).length;
                    return {
                        name: catName,
                        image: categoryImages?.[catName] || null,
                        count
                    };
                })
                .filter((c: any) => c.count > 0)
                .slice(0, 4);

            fallbackProds = products
                .filter((p: any) => p.is_featured || Number(p.stock || 0) > 0)
                .slice(0, 2);
        }

        return {
            previewResults: matched.slice(0, 5),
            totalMatches: matched.length,
            suggestedCategories: fallbackCats,
            suggestedFeatured: fallbackProds
        };
    }, [isFocused, search, products, categories, categoryImages]);

    const handleProductSelect = (product: any) => {
        setSearch("");
        setIsFocused(false);

        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        setTimeout(() => {
            document.dispatchEvent(new CustomEvent('openProductModal', { detail: product }));
        }, 60);
    };

    const handleCategorySelect = (catName: string) => {
        setSearch("");
        setIsFocused(false);
        if (setSelectedCategory) setSelectedCategory(catName);

        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        const catalogAnchor = document.getElementById('catalog-grid-start');
        if (catalogAnchor) {
            const y = catalogAnchor.getBoundingClientRect().top + window.scrollY - 135;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
    };

    const handleViewAllResults = () => {
        setIsFocused(false);
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        const catalogAnchor = document.getElementById('catalog-grid-start');
        if (catalogAnchor) {
            const y = catalogAnchor.getBoundingClientRect().top + window.scrollY - 135;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
    };

    return (
        <AnimatePresence>
            {isFocused && search.trim().length > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute top-full left-0 right-0 mt-2 bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[0_14px_36px_-10px_rgba(0,0,0,0.08)] rounded-[var(--radius-card)] overflow-hidden z-[100] flex flex-col"
                >
                    {previewResults.length > 0 ? (
                        <>
                            <div className="flex flex-col max-h-[310px] overflow-y-auto no-scrollbar divide-y divide-[var(--store-border)]/30">
                                {previewResults.map((product: any) => {
                                    const cashPrice = Number(product.usd_cash_price || 0);
                                    const penalty = Number(product.usd_penalty || 0);
                                    const listPrice = cashPrice + penalty;
                                    const priceInBs = listPrice * Number(activeRate || 0);

                                    const totalStock =
                                        Array.isArray(product.product_variants) && product.product_variants.length > 0
                                            ? product.product_variants.reduce((acc: number, v: any) => acc + (Number(v.stock) || 0), 0)
                                            : Number(product.stock || 0);
                                    const isOut = totalStock <= 0;

                                    return (
                                        <div
                                            key={product.id}
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                handleProductSelect(product);
                                            }}
                                            className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-[var(--store-bg)] cursor-pointer transition-colors group/row"
                                        >
                                            <div className="w-10 h-10 shrink-0 bg-[var(--store-bg)] rounded-md border border-[var(--store-border)]/50 relative overflow-hidden flex items-center justify-center">
                                                {product.image_url ? (
                                                    <Image
                                                        src={getOptimizedUrl(product.image_url)}
                                                        alt={product.name}
                                                        fill
                                                        sizes="40px"
                                                        className={`object-cover transition-transform duration-300 group-hover/row:scale-105 ${isOut ? 'opacity-50 grayscale' : ''}`}
                                                    />
                                                ) : (
                                                    <ShoppingBag size={14} className="text-[var(--store-surface-text)]" />
                                                )}
                                            </div>

                                            <div className="flex flex-col min-w-0 flex-1 text-left">
                                                <span className="text-xs font-semibold text-[var(--store-text-main)] truncate">
                                                    {product.name}
                                                </span>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-[9px] font-mono font-medium text-[var(--store-surface-text)] uppercase tracking-widest truncate">
                                                        {product.category}
                                                    </span>
                                                    {isOut && (
                                                        <span className="text-[8px] font-mono uppercase tracking-wider text-[var(--store-surface-text)] opacity-75">
                                                            · Agotado
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-col items-end shrink-0 text-right">
                                                <span className="text-xs font-bold font-mono text-[var(--store-text-main)] tabular-nums leading-none">
                                                    ${cashPrice.toFixed(2)}
                                                </span>
                                                {activeRate > 0 && (
                                                    <span className="text-[9px] font-mono text-[var(--store-surface-text)] tabular-nums mt-1 leading-none">
                                                        Bs. {Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(priceInBs)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <button
                                type="button"
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleViewAllResults();
                                }}
                                className="w-full px-4 py-2.5 bg-[var(--store-bg)]/60 hover:bg-[var(--store-bg)] border-t border-[var(--store-border)]/40 flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[var(--store-text-main)] transition-colors cursor-pointer"
                            >
                                <span>Ver todos los resultados ({totalMatches})</span>
                                <ArrowRight size={12} strokeWidth={1.75} />
                            </button>
                        </>
                    ) : (
                        /* 💎 ASISTENTE CONCIERGE DE RECUPERACIÓN (0 Callejones Sin Salida) */
                        <div className="p-4 space-y-4 text-left max-h-[380px] overflow-y-auto no-scrollbar">
                            <div className="space-y-1">
                                <p className="text-xs font-semibold text-[var(--store-text-main)]">
                                    No dimos con &ldquo;{search}&rdquo;, pero podemos guiarte
                                </p>
                                <p className="text-[11px] text-[var(--store-surface-text)] leading-relaxed">
                                    Explora nuestras categorías principales o descubre las piezas más buscadas de la tienda:
                                </p>
                            </div>

                            {/* Tarjetas de Categorías con Foto + Capa Oscura Semitransparente */}
                            {suggestedCategories.length > 0 && (
                                <div className="grid grid-cols-2 gap-2">
                                    {suggestedCategories.map((cat) => (
                                        <button
                                            key={`popover-cat-${cat.name}`}
                                            type="button"
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                handleCategorySelect(cat.name);
                                            }}
                                            className="group/cat relative h-16 rounded-lg overflow-hidden border border-[var(--store-border)]/40 flex flex-col justify-end p-2.5 text-left cursor-pointer active:scale-[0.98] transition-transform"
                                            style={{ backgroundColor: 'var(--store-primary)' }}
                                        >
                                            {cat.image && (
                                                <Image
                                                    src={getOptimizedUrl(cat.image)}
                                                    alt={cat.name}
                                                    fill
                                                    sizes="150px"
                                                    className="object-cover transition-transform duration-500 group-hover/cat:scale-105"
                                                />
                                            )}
                                            {/* Capa oscura semitransparente para contraste total del texto */}
                                            <div className="absolute inset-0 bg-black/50 group-hover/cat:bg-black/40 transition-colors" />

                                            <div className="relative z-10 min-w-0 w-full">
                                                <span className="block text-xs font-bold text-white truncate leading-tight">
                                                    {cat.name}
                                                </span>
                                                <span className="block text-[9px] font-mono text-white/80 uppercase tracking-wider mt-0.5">
                                                    {cat.count} {cat.count === 1 ? 'artículo' : 'artículos'}
                                                </span>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Sugerencias rápidas de productos destacados */}
                            {suggestedFeatured.length > 0 && (
                                <div className="space-y-1.5 pt-1 border-t border-[var(--store-border)]/35">
                                    <span className="text-[9px] font-mono uppercase tracking-widest text-[var(--store-surface-text)] block">
                                        Recomendados para ti
                                    </span>
                                    <div className="divide-y divide-[var(--store-border)]/25">
                                        {suggestedFeatured.map((prod: any) => {
                                            const cashPrice = Number(prod.usd_cash_price || 0);
                                            return (
                                                <div
                                                    key={`sug-${prod.id}`}
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        handleProductSelect(prod);
                                                    }}
                                                    className="py-2 flex items-center justify-between gap-3 hover:opacity-80 cursor-pointer transition-opacity"
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-8 h-8 rounded bg-[var(--store-bg)] border border-[var(--store-border)]/40 relative overflow-hidden shrink-0">
                                                            {prod.image_url && (
                                                                <Image
                                                                    src={getOptimizedUrl(prod.image_url)}
                                                                    alt={prod.name}
                                                                    fill
                                                                    sizes="32px"
                                                                    className="object-cover"
                                                                />
                                                            )}
                                                        </div>
                                                        <span className="text-xs font-medium text-[var(--store-text-main)] truncate">
                                                            {prod.name}
                                                        </span>
                                                    </div>
                                                    <span className="text-xs font-mono font-bold text-[var(--store-text-main)] shrink-0">
                                                        ${cashPrice.toFixed(2)}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <button
                                type="button"
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleCategorySelect('Todos');
                                }}
                                className="w-full py-2 rounded-lg bg-[var(--store-bg)] hover:opacity-85 border border-[var(--store-border)]/60 text-[11px] font-semibold text-[var(--store-text-main)] text-center transition-opacity cursor-pointer"
                            >
                                Explorar todo el catálogo
                            </button>
                        </div>
                    )}
                </motion.div>
            )}
        </AnimatePresence>
    );
});
LiveSearchPopover.displayName = 'LiveSearchPopover';

// 🚀 GENERADOR DETERMINISTA DE ANUNCIOS REALES DE LA TIENDA (Cero textos quemados o promesas falsas)
const buildRealStoreAnnouncements = (store: any): { icon: any; text: string }[] => {
    const items: { icon: any; text: string }[] = [];
    const sc = store?.shipping_config || {};
    const methods = sc.methods || {};
    const pc = store?.payment_config || {};
    const wc = store?.wholesale_config || {};

    // 1. Logística Nacional Real (Uno a uno por cada entidad de envío)
    const couriers: string[] = [];
    if (methods.mrw) couriers.push('MRW');
    if (methods.zoom) couriers.push('Zoom');
    if (methods.tealca) couriers.push('Tealca');

    couriers.forEach((courier) => {
        items.push({
            icon: Truck,
            text: sc.national_shipping_is_free
                ? `Envío Nacional Gratis vía ${courier}`
                : `Envíos Nacionales vía ${courier}`
        });
    });

    // 2. Logística Local Real
    if (methods.delivery && methods.pickup) {
        items.push({ icon: Package, text: 'Delivery Local y Retiro en Tienda' });
    } else if (methods.delivery) {
        items.push({ icon: Truck, text: 'Delivery Local Disponible' });
    } else if (methods.pickup) {
        items.push({ icon: Package, text: 'Retiro Personal en Tienda' });
    }

    // 3. Métodos de Pago Reales
    const activePays: string[] = [];
    if (pc.pago_movil?.active || pc.skylink?.active || pc.pago_flash?.active) activePays.push('Pago Móvil');
    if (pc.zelle?.active) activePays.push('Zelle');
    if (pc.binance?.active) activePays.push('Binance');
    if (pc.cash?.active) activePays.push('Efectivo');
    if (pc.transferencia?.active) activePays.push('Transferencia');
    if (pc.paypal?.active) activePays.push('PayPal');

    if (activePays.length > 0) {
        items.push({
            icon: CreditCard,
            text: `Pagos: ${activePays.slice(0, 3).join(' · ')}`
        });
    }

    // 4. Regla Mayorista Global Real
    if (wc.active && Number(wc.min_items) > 0 && Number(wc.discount_percentage) > 0) {
        items.push({
            icon: Zap,
            text: `Al Mayor: -${wc.discount_percentage}% desde ${wc.min_items} und`
        });
    }

    if (items.length === 0) {
        items.push({
            icon: ShieldCheck,
            text: store?.name ? `Catálogo Oficial · ${store.name}` : 'Catálogo Oficial'
        });
    }

    return items;
};



// 🚀 MICRO-COMPONENTE AISLADO: Ticker Vertical (Arriba -> Abajo) Alimentado por Datos Reales
const ClassicTrustTicker = memo(({
    announcements,
    centered = true,
    showIcon = true,
    iconSize = 13,
    className = ''
}: {
    announcements: { icon: any; text: string }[];
    centered?: boolean;
    showIcon?: boolean;
    iconSize?: number;
    className?: string;
}) => {
    const [tickerIndex, setTickerIndex] = useState(0);
    const safeList = announcements.length > 0 ? announcements : [{ icon: ShieldCheck, text: 'Catálogo Oficial' }];

    useEffect(() => {
        if (safeList.length <= 1) return;
        const interval = setInterval(() => {
            setTickerIndex((prev) => (prev + 1) % safeList.length);
        }, 3000);
        return () => clearInterval(interval);
    }, [safeList.length]);

    const currentItem = safeList[tickerIndex % safeList.length];
    const ActiveIcon = currentItem.icon;

    return (
        <div
            className={`flex-1 min-w-0 flex items-center overflow-hidden h-[18px] relative ${centered ? 'justify-start md:justify-center' : 'justify-start'
                } ${className}`}
        >
            <AnimatePresence mode="wait">
                <motion.div
                    key={tickerIndex % safeList.length}
                    initial={{ y: -16, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 16, opacity: 0 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center gap-1.5 min-w-0 max-w-full"
                >
                    {showIcon && <ActiveIcon size={iconSize} strokeWidth={2.25} className="shrink-0" />}
                    <span className="truncate">{currentItem.text}</span>
                </motion.div>
            </AnimatePresence>
        </div>
    );
});
ClassicTrustTicker.displayName = 'ClassicTrustTicker';

// ==========================================
// 🚀 FUNCIONES PURAS DE CTA HERO (A Nivel de Módulo: 0 Re-alocaciones)
// ==========================================
const resolveCtaButtonBg = (fillStyle: string, rawColor?: string) => {
    if (fillStyle === 'outline_pill' || fillStyle === 'minimal_underline') {
        return 'transparent';
    }
    const clean = (rawColor || '').trim();
    if (!clean || clean === 'transparent') {
        return fillStyle === 'glass' ? 'rgba(255, 255, 255, 0.28)' : '#171717';
    }

    let r = 255, g = 255, b = 255, a = 1;
    if (clean.startsWith('#')) {
        const hex = clean.slice(1);
        if (hex.length === 3) {
            r = parseInt(hex[0] + hex[0], 16);
            g = parseInt(hex[1] + hex[1], 16);
            b = parseInt(hex[2] + hex[2], 16);
        } else if (hex.length >= 6) {
            r = parseInt(hex.slice(0, 2), 16);
            g = parseInt(hex.slice(2, 4), 16);
            b = parseInt(hex.slice(4, 6), 16);
            if (hex.length === 8) {
                a = parseInt(hex.slice(6, 8), 16) / 255;
            }
        }
    } else if (clean.startsWith('rgb')) {
        const nums = clean.match(/\d+(\.\d+)?/g);
        if (nums && nums.length >= 3) {
            r = Number(nums[0]);
            g = Number(nums[1]);
            b = Number(nums[2]);
            a = nums.length >= 4 ? Number(nums[3]) : 1;
        }
    }

    if (fillStyle === 'glass') {
        const glassAlpha = a >= 0.88 || a <= 0.02 ? 0.32 : Number(a.toFixed(2));
        return `rgba(${r}, ${g}, ${b}, ${glassAlpha})`;
    }

    return a < 0.1 ? `rgb(${r}, ${g}, ${b})` : clean;
};

// ==========================================
// 💎 CONTEXTO INTERNO Y SUB-COMPONENTES ESTÁTICOS (Cero Desmontaje DOM)
// ==========================================
interface StoreHeaderInternalCtx {
    props: StoreHeaderProps;
    liveTheme: any;
    heroCta: any;
    isMobileMenuOpen: boolean;
    setIsMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
    setIsMinimalSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
    handleOpenCart: () => void;
    executeHeroButtonAction: (btn?: any) => void;
}

const StoreHeaderContext = createContext<StoreHeaderInternalCtx | null>(null);

const useStoreHeaderCtx = () => {
    const ctx = useContext(StoreHeaderContext);
    if (!ctx) throw new Error('useStoreHeaderCtx must be used within StoreHeader');
    return ctx;
};

const HeroInteractiveCtaOverlay = () => {
    const { heroCta, executeHeroButtonAction } = useStoreHeaderCtx();
    if (!heroCta) return null;

    const renderHeroCtaButton = (btn: any, key: string, vpConfig?: any, isMobileViewport?: boolean) => {
        if (!btn) return null;

        const hasTwoInRow = vpConfig?.secondary_button_enabled && (vpConfig?.buttons_layout || 'row') === 'row';
        const maxAllowed = isMobileViewport && hasTwoInRow ? 1.32 : isMobileViewport ? 1.5 : 1.65;
        const scale = Math.min(maxAllowed, Math.max(0.65, Number(btn.scale || 1)));

        const padXCqw = isMobileViewport ? (hasTwoInRow ? 3.8 : 5.2) * scale : 3.4 * scale;
        const padYCqw = isMobileViewport ? (hasTwoInRow ? 2.2 : 2.75) * scale : 1.55 * scale;
        const fontCqw = isMobileViewport ? (hasTwoInRow ? 3.1 : 3.5) * scale : 1.95 * scale;

        const radiusClass = btn.radius === 'pill' ? 'rounded-full' : btn.radius === 'rounded' ? 'rounded-[10px]' : 'rounded-none';
        const shadowColor = btn.shadow_color || 'rgba(0, 0, 0, 0.35)';
        const boxShadow =
            btn.shadow === 'crisp'
                ? `0 6px 20px -2px ${shadowColor}, 0 2px 6px -1px ${shadowColor}`
                : btn.shadow === 'subtle'
                    ? `0 3px 10px -1px ${shadowColor}`
                    : 'none';

        if (btn.fill_style === 'minimal_underline') {
            return (
                <button
                    key={key}
                    type="button"
                    onClick={() => executeHeroButtonAction(btn)}
                    style={{
                        color: btn.text_color || '#FFFFFF',
                        borderColor: btn.border_color || '#FFFFFF',
                        fontFamily: btn.font_family || 'var(--font-inter), sans-serif',
                        textShadow: btn.shadow !== 'none' ? `0 2px 8px ${shadowColor}` : 'none',
                        fontSize: `${fontCqw.toFixed(2)}cqw`
                    }}
                    className="pointer-events-auto inline-flex items-center gap-[0.8cqw] pb-[0.3cqw] border-b font-medium tracking-wider uppercase transition-opacity hover:opacity-75 active:scale-95 cursor-pointer whitespace-nowrap"
                >
                    <span>{btn.text || 'Comprar Ahora'}</span>
                </button>
            );
        }

        const backgroundColor = resolveCtaButtonBg(btn.fill_style, btn.bg_color);

        return (
            <button
                key={key}
                type="button"
                onClick={() => executeHeroButtonAction(btn)}
                style={{
                    backgroundColor,
                    color: btn.text_color || '#FFFFFF',
                    borderColor: btn.border_color || '#FFFFFF',
                    borderWidth: btn.border_width || '1px',
                    borderStyle: btn.border_width === '0px' ? 'none' : 'solid',
                    fontFamily: btn.font_family || 'var(--font-inter), sans-serif',
                    boxShadow,
                    paddingLeft: `${padXCqw.toFixed(2)}cqw`,
                    paddingRight: `${padXCqw.toFixed(2)}cqw`,
                    paddingTop: `${padYCqw.toFixed(2)}cqw`,
                    paddingBottom: `${padYCqw.toFixed(2)}cqw`,
                    fontSize: `${fontCqw.toFixed(2)}cqw`,
                    backdropFilter: btn.fill_style === 'glass' ? 'blur(14px) saturate(160%)' : undefined,
                    WebkitBackdropFilter: btn.fill_style === 'glass' ? 'blur(14px) saturate(160%)' : undefined
                }}
                className={`pointer-events-auto inline-flex items-center justify-center font-medium tracking-wide leading-none transition-all duration-200 hover:opacity-90 active:scale-95 cursor-pointer whitespace-nowrap ${radiusClass}`}
            >
                <span>{btn.text || 'Comprar Ahora'}</span>
            </button>
        );
    };

    const renderViewportOverlayContent = (vpConfig: any, isMobileViewport: boolean) => {
        if (!vpConfig || !vpConfig.enabled || !vpConfig.primary_button) return null;

        const posX = Math.max(0, Math.min(100, typeof vpConfig.pos_x === 'number' ? vpConfig.pos_x : 50));
        const posY = Math.max(0, Math.min(100, typeof vpConfig.pos_y === 'number' ? vpConfig.pos_y : 82));
        const isStacked = vpConfig.buttons_layout === 'column';

        const textAlignClass = posX > 64 ? 'items-end text-right' : posX >= 36 ? 'items-center text-center' : 'items-start text-left';
        const buttonsAlignClass = isStacked
            ? posX > 64 ? 'flex-col items-end' : posX >= 36 ? 'flex-col items-center' : 'flex-col items-start'
            : posX > 64 ? 'flex-row flex-nowrap items-center justify-end' : posX >= 36 ? 'flex-row flex-nowrap items-center justify-center' : 'flex-row flex-nowrap items-center justify-start';

        const descShadowColor = vpConfig.description_shadow_color || 'rgba(0, 0, 0, 0.55)';
        const textShadow =
            vpConfig.description_shadow === 'crisp'
                ? `0 2px 12px ${descShadowColor}, 0 1px 3px ${descShadowColor}`
                : vpConfig.description_shadow === 'subtle'
                    ? `0 1px 6px ${descShadowColor}`
                    : 'none';

        const descFontCqw = isMobileViewport
            ? vpConfig.description_size === 'lg' ? '4.4cqw' : vpConfig.description_size === 'sm' ? '3.1cqw' : '3.6cqw'
            : vpConfig.description_size === 'lg' ? '2.5cqw' : vpConfig.description_size === 'sm' ? '1.5cqw' : '1.95cqw';

        return (
            <div className="@container absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute inset-[3%] pointer-events-none">
                    <div
                        style={{
                            left: `${posX}%`,
                            top: `${posY}%`,
                            transform: `translate(-${posX}%, -${posY}%)`
                        }}
                        className={`absolute w-max max-w-full flex flex-col ${textAlignClass} gap-[1.2cqw]`}
                    >
                        {vpConfig.description_text && vpConfig.description_text.trim().length > 0 && (
                            <p
                                style={{
                                    fontFamily: vpConfig.description_font || 'var(--font-inter), sans-serif',
                                    color: vpConfig.description_color || '#FFFFFF',
                                    textShadow,
                                    fontSize: descFontCqw
                                }}
                                className="font-normal leading-relaxed max-w-[86cqw] whitespace-normal"
                            >
                                {vpConfig.description_text}
                            </p>
                        )}

                        <div
                            style={{ gap: isMobileViewport ? '2.2cqw' : '1.2cqw' }}
                            className={`flex items-center justify-center ${buttonsAlignClass}`}
                        >
                            {renderHeroCtaButton(vpConfig.primary_button, `hero-btn-1-${isMobileViewport ? 'm' : 'd'}`, vpConfig, isMobileViewport)}
                            {vpConfig.secondary_button_enabled && vpConfig.secondary_button &&
                                renderHeroCtaButton(vpConfig.secondary_button, `hero-btn-2-${isMobileViewport ? 'm' : 'd'}`, vpConfig, isMobileViewport)}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const desktopCfg = heroCta.desktop || heroCta;
    const mobileCfg = heroCta.mobile || heroCta;

    return (
        <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
            <div className="hidden md:block relative w-full h-full">
                {renderViewportOverlayContent(desktopCfg, false)}
            </div>
            <div className="block md:hidden relative w-full h-full">
                {renderViewportOverlayContent(mobileCfg, true)}
            </div>
        </div>
    );
};

const LogoBlock = ({ centered = false }: { centered?: boolean }) => {
    const { props, liveTheme } = useStoreHeaderCtx();
    const liveLogoUrl = liveTheme.layout?.logo_url || props.store.logo_url;
    const isPng = liveTheme.layout?.logo_type === 'png_transparent';

    return (
        <div className={`flex items-center gap-3 cursor-pointer ${centered ? 'justify-center' : ''}`} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <div className="relative shrink-0 flex items-center justify-center">
                {liveLogoUrl ? (
                    <Image
                        src={getOptimizedUrl(liveLogoUrl)}
                        width={isPng ? 140 : 44}
                        height={isPng ? 44 : 44}
                        className={`object-contain transition-all ${isPng
                            ? 'bg-transparent border-0 shadow-none w-24 h-8 md:w-32 md:h-10'
                            : 'w-10 h-10 md:w-11 md:h-11 bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)]'
                            } ${props.layoutStyle === 'minimal' && !isPng ? 'rounded-none' : 'rounded-full'}`}
                        alt="Logo"
                    />
                ) : (
                    <div className={`w-10 h-10 md:w-11 md:h-11 bg-[var(--store-surface)] flex items-center justify-center text-[var(--store-surface-text)] border-[length:var(--border-width-ui)] border-[var(--store-border)] shadow-[var(--shadow-ui)] ${props.layoutStyle === 'minimal' ? 'rounded-none' : 'rounded-full'}`}>
                        <ShoppingBag size={18} strokeWidth={1.5} />
                    </div>
                )}
            </div>

            {!isPng && (
                <h1 className={`text-base md:text-lg font-semibold text-[var(--store-text-main)] tracking-tight leading-none truncate max-w-[150px] md:max-w-[250px] ${centered ? 'hidden md:block' : ''}`}>
                    {props.store.name}
                </h1>
            )}
        </div>
    );
};

const RateBlock = ({ onPrimaryBg = false }: { onPrimaryBg?: boolean }) => {
    const { props } = useStoreHeaderCtx();
    return (
        <div className="flex items-center gap-2">
            {props.store?.store_type === 'restaurant' && (
                <StoreScheduleBadge storeHours={props.store.store_hours} storeType={props.store.store_type} />
            )}
            <button
                type="button"
                onClick={() => props.setIsRateModalOpen(true)}
                className="group flex items-center gap-2 px-2.5 py-1.5 shrink-0 rounded-[var(--radius-btn)] active:scale-95 transition-all cursor-pointer [-webkit-tap-highlight-color:transparent]"
            >
                <div className="flex items-center gap-1.5">
                    <span
                        className={`text-[9px] font-black uppercase tracking-wider transition-colors hidden sm:block ${
                            onPrimaryBg
                                ? 'text-[var(--store-primary-text)]/85 group-hover:text-[var(--store-primary-text)]'
                                : 'text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)]'
                        }`}
                    >
                        {props.isEur ? 'Tasa EUR' : 'Tasa BCV'}
                    </span>
                    <span
                        className={`text-[9px] font-black uppercase tracking-wider transition-colors sm:hidden ${
                            onPrimaryBg
                                ? 'text-[var(--store-primary-text)]/85 group-hover:text-[var(--store-primary-text)]'
                                : 'text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)]'
                        }`}
                    >
                        {props.isEur ? 'EUR' : 'BCV'}
                    </span>
                </div>
                <div
                    className={`h-3.5 w-[1px] ${
                        onPrimaryBg ? 'bg-[var(--store-primary-text)]/35' : 'bg-[var(--store-border)]/70'
                    }`}
                />
                <div
                    className={`flex items-baseline pt-[1px] font-mono text-[13px] font-bold tracking-tight border-b transition-colors pb-[1px] leading-none ${
                        onPrimaryBg
                            ? 'text-[var(--store-primary-text)] border-[var(--store-primary-text)]/35 group-hover:border-[var(--store-primary-text)]/80'
                            : 'text-[var(--store-text-main)] border-[var(--store-text-main)]/30 group-hover:border-[var(--store-text-main)]/75'
                    }`}
                >
                    <span className="mr-0.5 select-none font-sans text-xs opacity-80">Bs.</span>
                    <span className="tabular-nums">
                        {Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.activeRate)}
                    </span>
                </div>
            </button>
        </div>
    );
};

const IconsBlock = () => {
    const { props, handleOpenCart, isMobileMenuOpen, setIsMobileMenuOpen } = useStoreHeaderCtx();
    return (
        <div className="flex items-center gap-1">
            <button onClick={props.onProfileClick} className="relative p-2.5 md:p-3 rounded-full text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/60 transition-all duration-300 active:scale-95">
                <UserCircle size={24} strokeWidth={1.5} />
            </button>

            {props.orderHistory && props.orderHistory.length > 0 && (
                <button onClick={() => props.setIsHistoryModalOpen(true)} className="hidden md:flex relative p-2.5 md:p-3 rounded-full text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/60 transition-all duration-300 active:scale-95">
                    <Receipt size={24} strokeWidth={1.5} />
                    <span className="absolute top-1 right-1 bg-[var(--store-text-main)] text-[var(--store-bg)] text-[9px] font-bold w-4 h-4 flex items-center justify-center rounded-full">
                        {props.orderHistory.length}
                    </span>
                </button>
            )}

            <button data-cart-target="true" onClick={handleOpenCart} className={`hidden md:flex relative p-2.5 md:p-3 rounded-full transition-all duration-300 active:scale-95 ${props.hasItems ? 'text-[var(--store-text-main)] hover:text-[var(--store-text-main)]/60' : 'text-[var(--store-surface-text)] hover:text-[var(--store-primary)]'}`}>
                <motion.div animate={props.cartControls} className="inline-block origin-top">
                    <ShoppingCart size={24} strokeWidth={1.5} />
                </motion.div>
                <AnimatePresence>
                    {props.hasItems && (
                        <motion.span key={props.totalItems} initial={{ scale: 0, y: 10, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} className="absolute top-1 right-1 bg-[var(--store-text-main)] text-[var(--store-bg)] text-[9px] font-bold w-4 h-4 flex items-center justify-center rounded-full">
                            {props.totalItems}
                        </motion.span>
                    )}
                </AnimatePresence>
            </button>

            {props.layoutStyle !== 'classic' && (
                <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="md:hidden relative p-2.5 rounded-full text-[var(--store-text-main)] hover:text-[var(--store-primary)] transition-all duration-300 active:scale-90">
                    {isMobileMenuOpen ? <X size={24} strokeWidth={1.5} /> : <Menu size={24} strokeWidth={1.5} />}
                </button>
            )}
        </div>
    );
};

const CategoriesBlock = ({ isMinimal = false }: { isMinimal?: boolean }) => {
    const { props } = useStoreHeaderCtx();
    return (
        <div className="w-full md:flex-1 md:min-w-0 relative group flex items-center">
            {props.isBoutiqueMode ? (
                <div className="w-full flex items-center justify-between py-1 px-1 animate-in fade-in duration-500">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 bg-[var(--store-primary)]/10 px-2.5 py-1 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-primary)]/20 shadow-[var(--shadow-ui)]">
                            <Sparkles size={12} className="text-[var(--store-primary)]" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-[var(--store-primary)] hidden sm:inline">Pasillo VIP</span>
                        </div>
                        <h2 className="text-sm md:text-base font-black text-[var(--store-text-main)] truncate max-w-[150px] md:max-w-none">{props.selectedCategory}</h2>
                    </div>
                    <button onClick={props.exitBoutiqueMode} className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors active:scale-95 bg-[var(--store-surface)] px-3 py-1.5 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/50 shadow-[var(--shadow-ui)] shrink-0">
                        Ver Todo <ArrowRight size={12} />
                    </button>
                </div>
            ) : (
                <>
                    <div className="absolute left-2 z-20 hidden md:flex items-center pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <button onClick={() => props.scrollCategories('left')} className="pointer-events-auto p-2 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] bg-[var(--store-surface)] shadow-[var(--shadow-ui)] text-[var(--store-text-main)] active:scale-95 transition-all duration-150"><ChevronLeft size={14} strokeWidth={2.5} /></button>
                    </div>

                    <div
                        ref={props.categoryScrollRef}
                        onScroll={props.handleCategoryScroll}
                        className="w-full overflow-x-auto no-scrollbar py-2"
                        style={{ WebkitMaskImage: props.dynamicMask, maskImage: props.dynamicMask }}
                    >
                        <div className="flex items-center gap-2 min-w-max md:mx-auto md:w-fit px-1">
                            {props.categories.map((category) => {
                                const isActivePill = props.selectedCategory === category && !(category === 'Todos' && props.search.trim().length > 0);
                                return (
                                    <CategoryPill
                                        key={category}
                                        label={category}
                                        active={isActivePill}
                                        onClick={() => props.setSelectedCategory(category)}
                                        isMinimal={isMinimal}
                                        isPillNav={props.layoutStyle === 'pill_nav'}
                                    />
                                );
                            })}
                        </div>
                    </div>

                    <div className="absolute right-2 z-20 hidden md:flex items-center pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <button onClick={() => props.scrollCategories('right')} className="pointer-events-auto p-2 rounded-[var(--radius-btn)] border-[length:var(--border-width-ui)] bg-[var(--store-surface)] shadow-[var(--shadow-ui)] text-[var(--store-text-main)] active:scale-95 transition-all duration-150"><ChevronRight size={14} strokeWidth={2.5} /></button>
                    </div>
                </>
            )}
        </div>
    );
};

const MobileMenu = () => {
    const { props, isMobileMenuOpen, setIsMobileMenuOpen, setIsMinimalSearchOpen } = useStoreHeaderCtx();

    if (props.layoutStyle === 'minimal') {
        return (
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <motion.div
                        initial={{ x: '-100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '-100%' }}
                        transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
                        className="fixed inset-0 z-[100] bg-[var(--store-bg)] flex flex-col w-full h-[100dvh] overflow-hidden"
                    >
                        <div className="flex justify-between items-center px-6 py-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--store-surface-text)] shrink-0">
                            <span>Menú</span>
                            <button onClick={() => setIsMobileMenuOpen(false)} className="flex items-center gap-1.5 hover:text-[var(--store-text-main)] transition-colors active:scale-90">
                                Cerrar <X size={14} strokeWidth={1} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-6 no-scrollbar">
                            {props.categories.map((cat, idx) => (
                                <button
                                    key={cat}
                                    onClick={() => {
                                        props.setSelectedCategory(cat);
                                        setIsMobileMenuOpen(false);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className="flex items-center gap-5 text-left group w-full"
                                >
                                    <span className="text-[10px] font-mono text-[var(--store-surface-text)] opacity-70 mt-1">
                                        {(idx + 1).toString().padStart(2, '0')}
                                    </span>
                                    <span className="text-3xl md:text-4xl font-heading text-[var(--store-text-main)] group-hover:opacity-60 transition-opacity tracking-tight">
                                        {cat}
                                    </span>
                                    <ChevronRight size={18} strokeWidth={1} className="text-[var(--store-surface-text)] ml-auto opacity-0 group-hover:opacity-100 transition-opacity -translate-x-4 group-hover:translate-x-0 duration-300" />
                                </button>
                            ))}
                        </div>

                        <div className="p-6 flex flex-col gap-5 shrink-0 border-t border-[var(--store-border)]/20">
                            <button onClick={() => { setIsMobileMenuOpen(false); setIsMinimalSearchOpen(true); }} className="flex items-center gap-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--store-text-main)] hover:opacity-70 transition-opacity">
                                <Search size={16} strokeWidth={1} /> Buscar en el catálogo
                            </button>
                            <button onClick={() => { setIsMobileMenuOpen(false); props.onProfileClick(); }} className="flex items-center gap-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--store-text-main)] hover:opacity-70 transition-opacity">
                                <UserCircle size={16} strokeWidth={1} /> Mi Cuenta
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        );
    }

    if (props.layoutStyle === 'pill_nav') {
        return (
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <div className="fixed inset-0 z-[100] md:hidden flex justify-end">
                        {/* Backdrop suave */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3, ease: 'easeOut' }}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className="fixed inset-0 bg-black/30 backdrop-blur-[3px]"
                        />

                        {/* Drawer Lateral Beauty (Soft & Tactile) */}
                        <motion.aside
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                            className="relative z-10 w-[85vw] max-w-[350px] h-[100dvh] bg-[var(--store-bg)]/95 backdrop-blur-2xl border-l border-[var(--store-border)]/40 rounded-l-[28px] flex flex-col justify-between shadow-2xl overflow-hidden"
                        >
                            {/* Cabecera orgánica con botón circular */}
                            <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-[var(--store-border)]/30 shrink-0">
                                <div className="flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--store-primary)]" />
                                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--store-surface-text)]">
                                        Colecciones
                                    </span>
                                </div>
                                <button
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    className="w-8 h-8 rounded-full bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/50 flex items-center justify-center text-[var(--store-text-main)] hover:opacity-75 active:scale-90 transition-all"
                                >
                                    <X size={15} strokeWidth={1.5} />
                                </button>
                            </div>

                            {/* Lista de Categorías estilo Pill / Boutique */}
                            <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar px-4 py-4">
                                <div className="flex flex-col gap-1.5">
                                    {props.categories.map((cat) => {
                                        const isActive = props.selectedCategory === cat;
                                        return (
                                            <button
                                                key={cat}
                                                onClick={() => {
                                                    props.setSelectedCategory(cat);
                                                    setIsMobileMenuOpen(false);
                                                }}
                                                className={`w-full px-4 py-3 rounded-full flex items-center justify-between text-left transition-all duration-200 active:scale-[0.98] ${isActive
                                                    ? 'bg-[var(--store-primary)] text-[var(--store-primary-text)] font-semibold shadow-xs'
                                                    : 'text-[var(--store-text-main)] hover:bg-[var(--store-surface)] font-medium'
                                                    }`}
                                            >
                                                <span className="text-sm tracking-wide truncate pr-3">
                                                    {cat}
                                                </span>

                                                <ChevronRight
                                                    size={15}
                                                    strokeWidth={1.75}
                                                    className={`shrink-0 transition-transform duration-200 ${isActive
                                                        ? 'text-[var(--store-primary-text)] translate-x-0.5'
                                                        : 'text-[var(--store-surface-text)]/50'
                                                        }`}
                                                />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Pie de Utilidades en Cápsulas Suaves */}
                            <div className="p-5 border-t border-[var(--store-border)]/30 bg-[var(--store-surface)]/40 flex flex-col gap-3 shrink-0">
                                {props.orderHistory && props.orderHistory.length > 0 && (
                                    <button
                                        onClick={() => {
                                            setIsMobileMenuOpen(false);
                                            props.setIsHistoryModalOpen(true);
                                        }}
                                        className="w-full px-4 py-2.5 rounded-full bg-[var(--store-bg)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/60 flex items-center justify-between text-left active:scale-[0.98] transition-all shadow-2xs"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--store-incentive)]" />
                                            <span className="text-xs font-semibold text-[var(--store-text-main)]">
                                                Mis Pedidos
                                            </span>
                                        </div>
                                        <span className="text-[11px] font-medium text-[var(--store-surface-text)] flex items-center gap-1">
                                            {props.orderHistory.length} <ChevronRight size={13} />
                                        </span>
                                    </button>
                                )}

                                <div className="flex items-center justify-between px-1 pt-0.5">
                                    <button
                                        onClick={() => {
                                            setIsMobileMenuOpen(false);
                                            props.onProfileClick();
                                        }}
                                        className="flex items-center gap-2 text-xs font-semibold text-[var(--store-text-main)] hover:opacity-75 active:scale-95 transition-all"
                                    >
                                        <UserCircle size={17} strokeWidth={1.5} />
                                        <span>Mi Cuenta</span>
                                    </button>

                                    <button
                                        onClick={() => {
                                            setIsMobileMenuOpen(false);
                                            props.setIsRateModalOpen(true);
                                        }}
                                        className="px-3 py-1 rounded-full bg-[var(--store-bg)] border border-[var(--store-border)]/50 text-[10px] font-semibold text-[var(--store-surface-text)] active:scale-95 transition-transform"
                                    >
                                        {props.isEur ? 'EUR' : 'BCV'} • Bs.{' '}
                                        {Intl.NumberFormat('es-VE', {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2,
                                        }).format(props.activeRate)}
                                    </button>
                                </div>
                            </div>
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>
        );
    }

    return (
        <AnimatePresence>
            {isMobileMenuOpen && (
                <div className="fixed inset-0 z-[100] md:hidden flex justify-end">
                    {/* Backdrop sutil con desenfoque */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
                    />

                    {/* Panel Lateral Suizo / Editorial */}
                    <motion.aside
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        className="relative z-10 w-[84vw] max-w-[360px] h-[100dvh] bg-[var(--store-bg)] border-l border-[var(--store-border)]/40 flex flex-col justify-between shadow-2xl overflow-hidden"
                    >
                        {/* Cabecera Reticular Suiza */}
                        <div className="px-6 py-5 flex items-center justify-between border-b border-[var(--store-border)]/30 shrink-0">
                            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--store-surface-text)]">
                                Índice
                            </span>
                            <button
                                onClick={() => setIsMobileMenuOpen(false)}
                                className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors active:scale-95"
                            >
                                Cerrar <X size={15} strokeWidth={1.25} />
                            </button>
                        </div>

                        {/* Directorio Editorial de Categorías */}
                        <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar px-6 py-2">
                            <div className="flex flex-col divide-y divide-[var(--store-border)]/20">
                                {props.categories.map((cat, idx) => {
                                    const isActive = props.selectedCategory === cat;
                                    return (
                                        <button
                                            key={cat}
                                            onClick={() => {
                                                props.setSelectedCategory(cat);
                                                setIsMobileMenuOpen(false);
                                            }}
                                            className="group py-4 flex items-baseline justify-between text-left transition-opacity active:opacity-60"
                                        >
                                            <div className="flex items-baseline gap-4 min-w-0 pr-3">
                                                <span
                                                    className={`font-mono text-[10px] tabular-nums shrink-0 transition-colors ${isActive
                                                        ? 'text-[var(--store-primary)] font-bold'
                                                        : 'text-[var(--store-surface-text)]/50 group-hover:text-[var(--store-text-main)]'
                                                        }`}
                                                >
                                                    {(idx + 1).toString().padStart(2, '0')}
                                                </span>
                                                <span
                                                    className={`text-lg tracking-tight truncate transition-colors ${isActive
                                                        ? 'font-bold text-[var(--store-text-main)]'
                                                        : 'font-normal text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)]'
                                                        }`}
                                                >
                                                    {cat}
                                                </span>
                                            </div>

                                            {/* Indicador minimalista sin ruido textual */}
                                            {isActive ? (
                                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--store-primary)] shrink-0 self-center" />
                                            ) : (
                                                <ArrowRight
                                                    size={14}
                                                    strokeWidth={1.25}
                                                    className="text-[var(--store-surface-text)] opacity-0 -translate-x-2 group-hover:opacity-60 group-hover:translate-x-0 transition-all duration-200 shrink-0 self-center"
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Pie de Utilidades (Mis Pedidos y Cuenta) */}
                        <div className="px-6 py-5 border-t border-[var(--store-border)]/30 bg-[var(--store-surface)]/30 flex flex-col gap-3.5 shrink-0">
                            {props.orderHistory && props.orderHistory.length > 0 && (
                                <button
                                    onClick={() => {
                                        setIsMobileMenuOpen(false);
                                        props.setIsHistoryModalOpen(true);
                                    }}
                                    className="w-full flex items-center justify-between pb-3.5 border-b border-[var(--store-border)]/20 text-left group active:opacity-70 transition-opacity"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--store-incentive)]" />
                                        <span className="text-xs font-medium tracking-tight text-[var(--store-text-main)]">
                                            Mis Pedidos
                                        </span>
                                    </div>
                                    <span className="font-mono text-[10px] tabular-nums text-[var(--store-surface-text)] flex items-center gap-1">
                                        {props.orderHistory.length} <ArrowRight size={11} strokeWidth={1.5} />
                                    </span>
                                </button>
                            )}

                            <div className="flex items-center justify-between text-[11px] text-[var(--store-surface-text)]">
                                <button
                                    onClick={() => {
                                        setIsMobileMenuOpen(false);
                                        props.onProfileClick();
                                    }}
                                    className="font-medium text-[var(--store-text-main)] hover:opacity-70 transition-opacity flex items-center gap-2"
                                >
                                    <UserCircle size={15} strokeWidth={1.5} />
                                    <span>Mi Cuenta</span>
                                </button>

                                <span className="font-mono text-[10px] tabular-nums opacity-75">
                                    {props.isEur ? 'EUR' : 'BCV'} Bs.{' '}
                                    {Intl.NumberFormat('es-VE', {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                    }).format(props.activeRate)}
                                </span>
                            </div>
                        </div>
                    </motion.aside>
                </div>
            )}
        </AnimatePresence>
    );
};

function StoreHeader(props: StoreHeaderProps) {
    const [isSearchFocused, setIsSearchFocused] = useState(false);
    const [isMinimalSearchOpen, setIsMinimalSearchOpen] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const handleOpenCart = () => {
        const event = new CustomEvent('toggleCartDrawer', { bubbles: true, composed: true });
        window.dispatchEvent(event);
        document.dispatchEvent(event);

        const cartSection = document.getElementById('cart-section') || document.getElementById('floating-checkout') || document.getElementById('bolsa');
        if (cartSection) {
            cartSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const liveTheme = useMemo(() => normalizeThemeConfig(props.store?.theme_config), [props.store?.theme_config]);
    const heroCta = props.store?.theme_config?.layout?.hero_cta || liveTheme.layout?.hero_cta;
    const mobileAspectClass = heroCta?.mobile_banner_ratio || 'aspect-[9/10]';
    const mobileObjectPosition = `${heroCta?.mobile_focal_x ?? 50}% ${heroCta?.mobile_focal_y ?? 50}%`;

    // 💎 ANUNCIOS REALES DERIVADOS DE LA CONFIGURACIÓN DE LA TIENDA
    const realAnnouncements = useMemo(() => buildRealStoreAnnouncements(props.store), [props.store]);
    const agnosticSearchPlaceholder = props.store?.name
        ? `Buscar en ${props.store.name}...`
        : "Buscar en el catálogo...";

    const executeHeroButtonAction = (btn?: {
        action_type?: 'catalog' | 'product' | 'bestsellers';
        target_product_id?: string | number | null;
    }) => {
        if (!btn) return;

        if (btn.action_type === 'product' && btn.target_product_id) {
            const targetProd = (props.products || []).find(
                (p: any) => String(p.id) === String(btn.target_product_id)
            );
            if (targetProd) {
                document.dispatchEvent(new CustomEvent('openProductModal', { detail: targetProd }));
                return;
            }
        }

        if (btn.action_type === 'bestsellers') {
            const bestsellersEl =
                document.getElementById('bestsellers-section') ||
                document.getElementById('catalog-grid-start');
            if (bestsellersEl) {
                const y = bestsellersEl.getBoundingClientRect().top + window.scrollY - 125;
                window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
                return;
            }
        }

        const catalogAnchor = document.getElementById('catalog-grid-start');
        if (catalogAnchor) {
            const y = catalogAnchor.getBoundingClientRect().top + window.scrollY - 130;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        } else {
            window.scrollTo({ top: 520, behavior: 'smooth' });
        }
    };

    const categoryImages = useMemo(() => {
        const customImages = props.store?.category_images || {};
        const map: Record<string, string> = { ...customImages };
        const productList = props.products;

        if (productList && Array.isArray(productList)) {
            props.categories.forEach((cat) => {
                if (cat === 'Todos' || map[cat]) return;
                const catClean = cat.trim().toLowerCase();
                const catProducts = productList.filter(
                    (p: any) => p.category?.trim().toLowerCase() === catClean
                );
                const sorted = [...catProducts].sort(
                    (a: any, b: any) => (a.display_order || 0) - (b.display_order || 0)
                );
                const productWithImage = sorted.find((p: any) => p.image_url);
                if (productWithImage?.image_url) {
                    map[cat] = productWithImage.image_url;
                }
            });
        }
        return map;
    }, [props.store?.category_images, props.categories, props.products]);

   const renderSearchBlock = (isDense: boolean = false, customWidthClass?: string) => {
        const searchShape = liveTheme.shapes?.search_bar_shape || 'pill';
        const isUnderlined =
            searchShape === 'minimal_underlined' ||
            (props.layoutStyle === 'brutalist' && searchShape !== 'pill' && searchShape !== 'rounded');
        const isMonoSearch = props.layoutStyle === 'brutalist' || props.layoutStyle === 'dense_search';

        return (
            <div
                className={`relative flex-1 group min-w-0 [-webkit-tap-highlight-color:transparent] ${
                    customWidthClass ? customWidthClass : isDense ? 'w-full' : 'w-full md:max-w-sm'
                }`}
            >
                <div
                    style={
                        isUnderlined
                            ? {
                                  borderBottomWidth: '1.5px',
                                  borderBottomStyle: 'solid',
                                  borderBottomColor: 'color-mix(in srgb, var(--store-text-main) 26%, var(--store-border))'
                              }
                            : {
                                  borderRadius: 'var(--radius-search)',
                                  borderWidth:
                                      liveTheme.shapes?.line_weight === 'none'
                                          ? '1px'
                                          : 'var(--border-width-ui)',
                                  borderStyle: 'solid',
                                  borderColor: isSearchFocused
                                      ? 'var(--store-text-main)'
                                      : 'color-mix(in srgb, var(--store-text-main) 22%, var(--store-border))'
                              }
                    }
                    className={`relative w-full flex items-center transition-all duration-300 [-webkit-tap-highlight-color:transparent] ${
                        isUnderlined
                            ? 'bg-transparent h-10 md:h-11 after:content-[""] after:absolute after:bottom-[-1.5px] after:left-0 after:right-0 after:h-[1.5px] after:bg-[var(--store-text-main)] after:scale-x-0 focus-within:after:scale-x-100 after:origin-left after:transition-transform after:duration-500 after:ease-[cubic-bezier(0.16,1,0.3,1)]'
                            : 'bg-[var(--store-surface)] h-11 md:h-11 shadow-[var(--shadow-ui)] overflow-hidden'
                    }`}
                >
                    <Search
                        size={15}
                        strokeWidth={1.65}
                        className={`shrink-0 transition-all duration-300 ${
                            isUnderlined ? 'ml-1' : 'ml-4'
                        } ${
                            isSearchFocused
                                ? 'text-[var(--store-text-main)] scale-105'
                                : 'text-[var(--store-surface-text)] group-hover:text-[var(--store-text-main)]'
                        }`}
                    />

                    <LivingSearchPlaceholder
                        storeName={props.store?.name}
                        categories={props.categories}
                        isHidden={Boolean(props.search) || isSearchFocused}
                        isMono={isMonoSearch}
                    />

                    <input
                        type="text"
                        aria-label={agnosticSearchPlaceholder}
                        placeholder={isSearchFocused ? agnosticSearchPlaceholder : ''}
                        value={props.search}
                        onChange={(e) => {
                            props.setSearch(e.target.value);
                            if (!isSearchFocused) setIsSearchFocused(true);
                        }}
                        onFocus={() => setIsSearchFocused(true)}
                        onBlur={() => {
                            setTimeout(() => setIsSearchFocused(false), 200);
                        }}
                        style={{
                            borderRadius: isUnderlined ? '0px' : 'var(--radius-search)',
                            outline: 'none',
                            boxShadow: 'none'
                        }}
                        className={`w-full h-full bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 shadow-none appearance-none [-webkit-tap-highlight-color:transparent] text-[16px] md:text-[13px] text-[var(--store-text-main)] placeholder:text-[var(--store-surface-text)]/55 transition-colors ${
                            isUnderlined ? 'pl-3 pr-8' : 'pl-3 pr-9'
                        } ${
                            isMonoSearch
                                ? 'font-mono font-semibold uppercase tracking-[0.12em]'
                                : 'font-normal tracking-wide'
                        }`}
                    />

                    {props.search && (
                        <button
                            type="button"
                            onClick={() => {
                                props.setSearch('');
                                setIsSearchFocused(false);
                            }}
                            className={`absolute top-1/2 -translate-y-1/2 text-[var(--store-surface-text)] hover:text-[var(--store-text-main)] transition-colors cursor-pointer [-webkit-tap-highlight-color:transparent] ${
                                isUnderlined ? 'right-1' : 'right-3.5'
                            }`}
                        >
                            <X size={15} strokeWidth={1.75} />
                        </button>
                    )}
                </div>

               <LiveSearchPopover
                    search={props.search}
                    products={props.products}
                    activeRate={props.activeRate}
                    isFocused={isSearchFocused}
                    setIsFocused={setIsSearchFocused}
                    setSearch={props.setSearch}
                    categories={props.categories}
                    categoryImages={categoryImages}
                    setSelectedCategory={props.setSelectedCategory}
                />
            </div>
        );
    };
    const headerCtxValue: StoreHeaderInternalCtx = {
        props,
        liveTheme,
        heroCta,
        isMobileMenuOpen,
        setIsMobileMenuOpen,
        setIsMinimalSearchOpen,
        handleOpenCart,
        executeHeroButtonAction,
    };

    const renderHeaderLayout = () => {


        // ==========================================
        // 🛠️ RENDERIZADO: TEMA 2 - INDUSTRIAL PRO (DENSE SEARCH)
        // ==========================================
        if (props.layoutStyle === 'dense_search') {
            return (
                <>
                    {/* 1. ENCABEZADO STICKY (Datos Reales de Logística y Pagos) */}
                    <div className={`sticky top-0 z-40 bg-[var(--store-bg)] border-b-[length:var(--border-width-ui)] border-[var(--store-border)] transition-transform duration-300 will-change-transform ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>

                        <div className="bg-[var(--store-surface)] border-b border-[var(--store-border)]/40 px-4 md:px-8 py-2 flex justify-between items-center gap-3 text-[10px] font-mono">
                            <div className="flex items-center gap-2 min-w-0 flex-1 font-bold text-[var(--store-text-main)]">
                                <span className="w-1.5 h-1.5 bg-[var(--store-primary)] shrink-0" />
                                <ClassicTrustTicker
                                    announcements={realAnnouncements}
                                    centered={false}
                                    showIcon={false}
                                />
                            </div>
                            <RateBlock />
                        </div>

                        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-3.5 flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-4 md:gap-8">
                                <LogoBlock />
                                <div className="hidden md:flex flex-1 max-w-3xl">{renderSearchBlock(true)}</div>
                                <div className="flex items-center gap-1.5 shrink-0"><IconsBlock /></div>
                            </div>
                            <div className="block md:hidden w-full">{renderSearchBlock(true)}</div>
                            <div className="pt-1 hidden md:block"><CategoriesBlock /></div>
                        </div>

                    </div>
                    <MobileMenu />

                    {/* 2. HERO BANNER INDUSTRIAL */}
                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) && (
                        <div className="relative w-full bg-[var(--store-bg)] flex justify-center overflow-hidden -mt-[1px]">
                            <div className="relative w-full">
                                {(liveTheme.layout?.hero_desktop_url || props.store.hero_url) && (
                                    <div className="hidden md:block w-full">
                                        <Image
                                            src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)}
                                            alt="Banner de escritorio"
                                            width={1920}
                                            height={600}
                                            className="w-full h-auto block"
                                            priority
                                        />
                                    </div>
                                )}

                                {liveTheme.layout?.hero_mobile_url && (
                                    <div className="block md:hidden w-full">
                                        <div className={`relative w-full ${mobileAspectClass} overflow-hidden`}>
                                            <Image
                                                src={getOptimizedUrl(liveTheme.layout.hero_mobile_url)}
                                                alt="Portada móvil"
                                                fill
                                                style={{ objectPosition: mobileObjectPosition }} className="object-cover"
                                                priority
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                            <HeroInteractiveCtaOverlay />
                        </div>
                    )}
                </>
            );
        }

        // ==========================================
        // 💎 RENDERIZADO: TEMA 3 - MINIMAL LUXURY (GLASS HEADER)
        // ==========================================
        if (props.layoutStyle === 'minimal') {
            const customHeroSubtitle = liveTheme.layout?.hero_subtitle?.trim();

            return (
                <>
                    <div className={`fixed top-0 left-0 right-0 z-40 bg-[var(--store-bg)]/80 backdrop-blur-md border-b-[length:var(--border-width-ui)] border-[var(--store-border)]/30 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>

                        {/* Top Bar Elegante con Ticker Vertical */}
                        <div className="bg-[var(--store-primary)] text-[var(--store-primary-text)] px-4 md:px-8 py-1.5 flex justify-between items-center gap-4 text-[8px] md:text-[9px] uppercase tracking-[0.2em] font-bold">
                            <ClassicTrustTicker
                                announcements={realAnnouncements}
                                centered={false}
                                showIcon={false}
                                className="opacity-90"
                            />
                            <div className="flex items-center gap-2 opacity-90 shrink-0">
                                <span>{props.isEur ? 'Tasa EUR' : 'Tasa BCV'}: Bs. {Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.activeRate)}</span>
                            </div>
                        </div>

                        {/* Main Header Simétrico */}
                        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-4 md:py-5 flex items-center justify-between">
                            <div className="flex-1 flex justify-start">
                                <button onClick={() => setIsMobileMenuOpen(true)} className="flex items-center gap-2 text-[var(--store-text-main)] hover:opacity-70 transition-opacity active:scale-95">
                                    <Menu size={22} strokeWidth={1} />
                                    <span className="hidden md:block text-[10px] font-bold uppercase tracking-widest mt-0.5">Menú</span>
                                </button>
                            </div>

                            <div className="flex-1 flex justify-center">
                                <LogoBlock centered />
                            </div>

                            <div className="flex-1 flex justify-end items-center gap-1 md:gap-3">
                                <button onClick={() => setIsMinimalSearchOpen(!isMinimalSearchOpen)} className="w-10 h-10 flex items-center justify-center text-[var(--store-text-main)] hover:opacity-70 transition-opacity active:scale-95">
                                    {isMinimalSearchOpen ? <X size={20} strokeWidth={1} /> : <Search size={20} strokeWidth={1} />}
                                </button>
                                <button onClick={props.onProfileClick} className="w-10 h-10 hidden md:flex items-center justify-center text-[var(--store-text-main)] hover:opacity-70 transition-opacity active:scale-95">
                                    <UserCircle size={22} strokeWidth={1} />
                                </button>
                                <button data-cart-target="true" onClick={handleOpenCart} className="hidden md:flex relative p-2 text-[var(--store-text-main)] hover:opacity-70 transition-opacity active:scale-95">
                                    <motion.div animate={props.cartControls} className="flex items-center justify-center origin-top">
                                        <ShoppingBag size={20} strokeWidth={1} />
                                    </motion.div>
                                    <AnimatePresence>
                                        {props.hasItems && (
                                            <motion.span key={props.totalItems} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute top-1.5 right-1 bg-[var(--store-text-main)] text-[var(--store-bg)] text-[8px] font-bold w-3.5 h-3.5 flex items-center justify-center rounded-full">
                                                {props.totalItems}
                                            </motion.span>
                                        )}
                                    </AnimatePresence>
                                </button>
                            </div>
                        </div>

                        {/* Buscador Desplegable Editorial */}
                        <AnimatePresence>
                            {isMinimalSearchOpen && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: "visible" } }}
                                    exit={{ height: 0, opacity: 0, overflow: "hidden" }}
                                    style={{ overflow: "hidden" }}
                                    className="flex justify-center bg-[var(--store-bg)] border-t border-[var(--store-border)]/30 px-4 md:px-8"
                                >
                                    <div className="w-full max-w-2xl my-5">
                                        {renderSearchBlock(true)}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    <MobileMenu />

                    {/* 💎 2. HERO BANNER EDITORIAL RESPONSIVO (Subtítulo solo si fue configurado por la tienda) */}
                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) ? (
                        <div className="w-full bg-[var(--store-bg)] flex justify-center overflow-hidden pt-[90px] md:pt-[130px]">
                            <div className="w-full max-w-[1500px] px-4 md:px-12 py-4 md:py-6">
                                <div className="relative w-full overflow-hidden rounded-[var(--radius-card)] border-[length:var(--border-width-ui)] border-[var(--store-border)]/30 bg-[var(--store-surface)]">
                                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url) && (
                                        <div className="hidden md:block w-full">
                                            <Image
                                                src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)}
                                                alt="Banner de escritorio"
                                                width={1920}
                                                height={600}
                                                className="w-full h-auto block"
                                                priority
                                            />
                                        </div>
                                    )}

                                    {liveTheme.layout?.hero_mobile_url && (
                                        <div className="block md:hidden w-full">
                                            <div className={`relative w-full ${mobileAspectClass} overflow-hidden`}>
                                                <Image
                                                    src={getOptimizedUrl(liveTheme.layout.hero_mobile_url)}
                                                    alt="Portada móvil"
                                                    fill
                                                    style={{ objectPosition: mobileObjectPosition }} className="object-cover"
                                                    priority
                                                />
                                            </div>
                                        </div>
                                    )}
                                    <HeroInteractiveCtaOverlay />
                                </div>

                                {customHeroSubtitle && (
                                    <div className="w-full text-center py-5 border-b border-[var(--store-border)]/20">
                                        <p className="font-heading italic text-xs md:text-sm text-[var(--store-surface-text)] tracking-wider">
                                            {customHeroSubtitle}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="w-full pt-[90px] md:pt-[120px] pointer-events-none shrink-0" />
                    )}
                </>
            );
        }

        // ==========================================
        // 🏴‍☠️ RENDERIZADO: TEMA 4 - BRUTALIST / ARCHITECTURAL
        // ==========================================
        if (props.layoutStyle === 'brutalist') {
            const marqueeEntries = [
                ...realAnnouncements.map(a => a.text.toUpperCase()),
                `TASA OFICIAL ${props.isEur ? 'EUR' : 'BCV'}: BS. ${Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.activeRate)}`
            ];

            return (
                <>
                    {/* 1. MARQUEE TICKER (Datos Reales del Comercio) */}
                    <div className="bg-[var(--store-primary)] text-[var(--store-primary-text)] py-2 overflow-hidden flex items-center select-none border-b border-[var(--store-bg)]/10">
                        <motion.div
                            animate={{ x: ["0%", "-50%"] }}
                            transition={{ repeat: Infinity, duration: 24, ease: "linear" }}
                            className="flex items-center gap-12 whitespace-nowrap text-[9px] md:text-[10px] font-mono uppercase tracking-[0.25em] opacity-90 font-medium"
                        >
                            {[...marqueeEntries, ...marqueeEntries].map((entry, idx) => (
                                <React.Fragment key={idx}>
                                    <span>{entry}</span>
                                    <span className="opacity-40">/</span>
                                </React.Fragment>
                            ))}
                        </motion.div>
                    </div>

                    {/* 2. ENCABEZADO MONOLÍTICO */}
                    <div className={`sticky top-0 z-40 bg-[var(--store-bg)]/95 backdrop-blur-xl border-b border-[var(--store-border)]/30 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>
                        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-4 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <LogoBlock />
                            </div>

                            <div className="hidden md:flex flex-1 max-w-md justify-center">
                                {renderSearchBlock(false, 'w-full max-w-sm')}
                            </div>

                            <div className="flex items-center gap-4 shrink-0">
                                <div className="hidden md:block"><RateBlock /></div>
                                <IconsBlock />
                            </div>
                        </div>

                        <div className="px-4 pb-4 flex flex-col gap-2 md:hidden">
                            {renderSearchBlock(true)}
                        </div>

                        <div className="px-4 md:px-8 pb-3 pt-1">
                            <CategoriesBlock isMinimal={true} />
                        </div>
                    </div>

                    <MobileMenu />

                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) && (
                        <div className="w-full bg-[var(--store-bg)] flex justify-center overflow-hidden border-b border-[var(--store-border)]/20">
                            <div className="relative w-full max-w-[1500px]">
                                {(liveTheme.layout?.hero_desktop_url || props.store.hero_url) && (
                                    <div className="hidden md:block w-full">
                                        <Image src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)} alt="Banner Principal" width={1920} height={600} className="w-full h-auto block" priority />
                                    </div>
                                )}
                                {liveTheme.layout?.hero_mobile_url && (
                                    <div className="block md:hidden w-full">
                                        <div className={`relative w-full ${mobileAspectClass} overflow-hidden`}>
                                            <Image src={getOptimizedUrl(liveTheme.layout.hero_mobile_url)} alt="Portada Móvil" fill className="object-cover object-center" priority />
                                        </div>
                                    </div>
                                )}
                                <HeroInteractiveCtaOverlay />
                            </div>
                        </div>
                    )}
                </>
            );
        }

        if (props.layoutStyle === 'pill_nav') {
            return (
                <>
                    <RestaurantScheduleBanner
                        storeHours={props.store.store_hours}
                        storeType={props.store.store_type}
                    />

                    <div className="bg-[var(--store-primary)] px-4 md:px-8 py-1 flex items-center justify-between gap-3 border-b border-[var(--store-border)]/40 text-xs font-bold">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                            {props.store?.store_type === 'restaurant' ? (
                                <StoreScheduleBadge storeHours={props.store.store_hours} storeType={props.store.store_type} />
                            ) : (
                                <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[10px] font-bold text-[var(--store-text-main)]">

                                    <ClassicTrustTicker
                                        announcements={realAnnouncements}
                                        centered={false}
                                        showIcon={false}
                                        className="uppercase tracking-wider font-mono text-[9px] text-[var(--store-primary-text)]"
                                    />
                                </div>
                            )}
                        </div>
                        <RateBlock onPrimaryBg />
                    </div>

                    <div className={`sticky top-0 z-40 bg-[var(--store-bg)]/95 backdrop-blur-xl border-b border-[var(--store-border)]/40 transition-transform duration-300 ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>
                        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-3.5 flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-4">
                                <LogoBlock />

                                <div className="hidden md:flex flex-1 max-w-lg">
                                    {renderSearchBlock(true)}
                                </div>

                                <IconsBlock />
                            </div>

                            <div className="block md:hidden w-full">
                                {renderSearchBlock(true)}
                            </div>

                            <div className="pt-1">
                                <CategoriesBlock />
                            </div>
                        </div>
                    </div>

                    {/* 👇 AGREGA ESTA LÍNEA AQUÍ */}
                    <MobileMenu />

                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) && (
                        <div className="relative w-full bg-[var(--store-bg)] flex justify-center overflow-hidden">
                            <div className="relative w-full max-w-[1500px]">
                                {(liveTheme.layout?.hero_desktop_url || props.store.hero_url) && (
                                    <div className="hidden md:block w-full">
                                        <Image src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)} alt="Banner Principal" width={1920} height={600} className="w-full h-auto block" priority />
                                    </div>
                                )}
                                {liveTheme.layout?.hero_mobile_url && (
                                    <div className="block md:hidden w-full">
                                        <div className={`relative w-full ${mobileAspectClass} overflow-hidden`}>
                                            <Image src={getOptimizedUrl(liveTheme.layout.hero_mobile_url)} alt="Portada Móvil" fill className="object-cover object-center" priority />
                                        </div>
                                    </div>
                                )}
                                <HeroInteractiveCtaOverlay />
                            </div>
                        </div>
                    )}
                </>
            );
        }

        // ==========================================
        // 💻 RENDERIZADO: TEMA 6 - MODULAR TECH (BENTO GRID & PERFORMANCE)
        // ==========================================
        if (props.layoutStyle === 'modular_tech') {
            const bentoPromos = (props.promotions || []).filter(p => p.is_active).slice(0, 2);
            const rawTrustBadges = liveTheme.layout?.trust_badges || [];
            // Si los badges son los genéricos por defecto ("En órdenes sobre $100"), los descartamos para no mostrar promesas falsas
            const hasCustomTrustBadges = rawTrustBadges.length > 0 && rawTrustBadges[0]?.description !== 'En órdenes sobre $100';

            return (
                <>
                    {/* 1. TOP BAR UTILITARIA CON TICKER VERTICAL */}
                    <div className="hidden md:flex items-center justify-between gap-6 px-8 py-2 bg-[var(--store-text-main)] text-[var(--store-bg)] text-[10px] font-bold uppercase tracking-widest">
                        <ClassicTrustTicker
                            announcements={realAnnouncements}
                            centered={false}
                            showIcon={true}
                            iconSize={12}
                            className="opacity-90"
                        />
                        <div className="opacity-90 shrink-0">
                            <span>{props.isEur ? 'Tasa EUR' : 'Tasa BCV'}: Bs. {Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.activeRate)}</span>
                        </div>
                    </div>

                    {/* 2. MAIN HEADER ESTRUCTURADO */}
                    <div className={`sticky top-0 z-40 bg-[var(--store-surface)] border-b border-[var(--store-border)] transition-transform duration-300 ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>
                        <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-3 md:py-4 flex flex-col md:flex-row items-center gap-3 md:gap-8">
                            <div className="flex items-center justify-between w-full md:w-auto">
                                <LogoBlock />
                                <div className="flex md:hidden items-center gap-3">
                                    <RateBlock />
                                    <IconsBlock />
                                </div>
                            </div>

                            <div className="w-full md:flex-1">
                                {renderSearchBlock(true)}
                            </div>
                            <div className="hidden md:flex items-center gap-4 shrink-0">
                                <IconsBlock />
                            </div>
                        </div>
                    </div>

                    <MobileMenu />

                    {/* 3. HERO & BENTO PROMO GRID */}
                    {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) && (
                        <div className="w-full bg-[var(--store-bg)] flex justify-center py-4 md:py-8 px-4 md:px-8 border-b border-[var(--store-border)]">
                            <div className="w-full max-w-[1500px]">
                                <div className={`hidden md:grid gap-4 items-stretch ${bentoPromos.length > 0 ? 'grid-cols-12' : 'grid-cols-1'}`}>
                                    <div
                                        className={`relative overflow-hidden bg-[var(--store-surface)] border-[var(--store-border)] ${bentoPromos.length > 0 ? 'col-span-8 aspect-[16/5]' : 'col-span-full aspect-[16/5]'}`}
                                        style={{ borderRadius: 'var(--radius-card)', borderWidth: 'var(--border-width-ui)', boxShadow: 'var(--shadow-ui)' }}
                                    >
                                        <Image src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)} alt="Hero" fill className="object-cover object-center" priority />
                                        <HeroInteractiveCtaOverlay />
                                    </div>

                                    {bentoPromos.length > 0 && (
                                        <div className={`col-span-4 h-full ${bentoPromos.length === 1 ? 'flex flex-col' : 'grid grid-rows-2 gap-4'}`}>
                                            {bentoPromos.map((promo: any) => {
                                                const isSinglePromo = bentoPromos.length === 1;
                                                const textColor = promo.text_color || '#ffffff';

                                                return (
                                                    <div
                                                        key={promo.id}
                                                        className={`relative overflow-hidden bg-[var(--store-surface)] border-[var(--store-border)] flex flex-col justify-between group cursor-pointer transition-all duration-300 ${isSinglePromo ? 'flex-1 p-6 lg:p-8' : 'p-5 lg:p-6 h-full'}`}
                                                        style={{
                                                            borderRadius: 'var(--radius-card)',
                                                            borderWidth: 'var(--border-width-ui)',
                                                            boxShadow: 'var(--shadow-ui)',
                                                            backgroundColor: promo.bg_color || 'var(--store-surface)'
                                                        }}
                                                        onClick={() => window.scrollTo({ top: 500, behavior: 'smooth' })}
                                                    >
                                                        {isSinglePromo ? (
                                                            <>
                                                                <div className="relative z-10">
                                                                    {promo.tagline && (
                                                                        <span className="text-[10px] lg:text-xs font-bold uppercase tracking-widest mb-1.5 block" style={{ color: textColor, opacity: 0.85 }}>
                                                                            {promo.tagline}
                                                                        </span>
                                                                    )}
                                                                    <h4 className="text-2xl lg:text-3xl font-black leading-tight tracking-tight line-clamp-2" style={{ color: textColor }}>
                                                                        {promo.title}
                                                                    </h4>
                                                                </div>

                                                                {promo.image_url && (
                                                                    <div className="relative flex-1 w-full h-full min-h-[180px] my-auto flex items-center justify-center overflow-hidden">
                                                                        <div className="relative w-full h-full flex items-center justify-center">
                                                                            <Image
                                                                                src={getOptimizedUrl(promo.image_url)}
                                                                                alt={promo.title}
                                                                                fill
                                                                                sizes="(max-width: 1024px) 33vw, 25vw"
                                                                                className="object-contain object-center inset-0 m-auto p-2 transition-transform duration-500 ease-out group-hover:scale-105 drop-shadow-xl"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                )}

                                                                <div
                                                                    className="relative z-10 self-start px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 border transition-all duration-300 backdrop-blur-md hover:scale-105"
                                                                    style={{
                                                                        color: textColor,
                                                                        borderColor: `${textColor}40`,
                                                                        backgroundColor: `${textColor}15`
                                                                    }}
                                                                >
                                                                    Ver Oferta <ArrowRight size={12} />
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <div className="flex items-center justify-between gap-4 h-full relative z-10">
                                                                <div className="flex flex-col justify-between h-full flex-1 min-w-0">
                                                                    <div>
                                                                        {promo.tagline && (
                                                                            <span className="text-[9px] lg:text-[10px] font-bold uppercase tracking-widest mb-1 block truncate" style={{ color: textColor, opacity: 0.85 }}>
                                                                                {promo.tagline}
                                                                            </span>
                                                                        )}
                                                                        <h4 className="text-base lg:text-xl font-black leading-tight tracking-tight line-clamp-2" style={{ color: textColor }}>
                                                                            {promo.title}
                                                                        </h4>
                                                                    </div>
                                                                    <div
                                                                        className="mt-3 self-start px-3 py-1.5 rounded-full text-[9px] font-bold uppercase tracking-widest flex items-center gap-1 border transition-all duration-300 backdrop-blur-md"
                                                                        style={{
                                                                            color: textColor,
                                                                            borderColor: `${textColor}40`,
                                                                            backgroundColor: `${textColor}15`
                                                                        }}
                                                                    >
                                                                        Ver Oferta <ArrowRight size={11} />
                                                                    </div>
                                                                </div>

                                                                {promo.image_url && (
                                                                    <div className="relative w-28 h-full min-h-[90px] shrink-0 flex items-center justify-center overflow-hidden">
                                                                        <Image
                                                                            src={getOptimizedUrl(promo.image_url)}
                                                                            alt={promo.title}
                                                                            fill
                                                                            sizes="140px"
                                                                            className="object-contain object-center inset-0 m-auto p-1 transition-transform duration-500 ease-out group-hover:scale-105 drop-shadow-md"
                                                                        />
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className={`block md:hidden w-full relative ${mobileAspectClass} overflow-hidden bg-[var(--store-surface)]`} style={{ borderRadius: 'var(--radius-card)', borderWidth: 'var(--border-width-ui)', boxShadow: 'var(--shadow-ui)' }}>
                                    <Image src={getOptimizedUrl(liveTheme.layout?.hero_mobile_url || props.store.hero_url)} alt="Hero Mobile" fill className="object-cover object-center" priority />
                                    <HeroInteractiveCtaOverlay />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 4. CINTILLO DE INSIGNIAS DE CONFIANZA (Solo si fueron personalizadas por la tienda) */}
                    {hasCustomTrustBadges && (
                        <div className="bg-[var(--store-surface)] border-b border-[var(--store-border)]">
                            <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-5 md:py-6 grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8">
                                {rawTrustBadges.map((badge: any) => (
                                    <div key={badge.id} className="flex flex-col md:flex-row items-start md:items-center gap-3 md:gap-4">
                                        <div className="p-2.5 bg-[var(--store-bg)] rounded-full text-[var(--store-primary)] border border-[var(--store-border)]/50 shrink-0">
                                            <TrustIcon name={badge.icon} className="w-5 h-5 md:w-6 md:h-6" />
                                        </div>
                                        <div className="flex flex-col">
                                            <h4 className="font-bold text-[var(--store-text-main)] text-xs md:text-sm tracking-tight">{badge.title}</h4>
                                            <p className="text-[10px] md:text-xs text-[var(--store-surface-text)] font-medium leading-snug mt-0.5">{badge.description}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 5. DIRECTORIO DE CATEGORÍAS (BENTO THUMBNAILS) */}
                    <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-6 md:py-8">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg md:text-xl font-black text-[var(--store-text-main)] tracking-tight">Explorar por Categoría</h3>
                        </div>
                        <div className="flex gap-4 md:gap-6 overflow-x-auto no-scrollbar pb-4 snap-x snap-mandatory px-1">
                            {props.categories.map((cat) => {
                                const isAll = cat === 'Todos';
                                const imgUrl = categoryImages[cat];
                                const isActive = props.selectedCategory === cat;

                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => { props.setSelectedCategory(cat); window.scrollTo({ top: 600, behavior: 'smooth' }); }}
                                        className="shrink-0 snap-start flex flex-col items-center gap-2.5 group outline-none cursor-pointer"
                                    >
                                        <div
                                            className={`w-20 h-20 md:w-28 md:h-28 flex items-center justify-center overflow-hidden transition-all duration-300 bg-[var(--store-surface)] border-[length:var(--border-width-ui)] border-[var(--store-border)] ${isActive ? 'ring-2 ring-[var(--store-primary)] ring-offset-2 ring-offset-[var(--store-bg)]' : 'hover:border-[var(--store-primary)]/50'}`}
                                            style={{ borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-ui)' }}
                                        >
                                            {isAll ? (
                                                <LayoutGrid size={28} className="text-[var(--store-text-main)] opacity-70 group-hover:opacity-100 transition-opacity" />
                                            ) : imgUrl ? (
                                                <div className="relative w-full h-full">
                                                    <Image src={getOptimizedUrl(imgUrl)} alt={cat} fill sizes="120px" className={`object-cover transition-transform duration-500 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
                                                </div>
                                            ) : (
                                                <span className="font-black text-[var(--store-text-main)] opacity-30 uppercase text-xs md:text-sm tracking-widest">{cat.substring(0, 3)}</span>
                                            )}
                                        </div>
                                        <span className={`text-[10px] md:text-xs text-center leading-tight transition-colors w-20 md:w-28 truncate ${isActive ? 'font-black text-[var(--store-primary)]' : 'font-bold text-[var(--store-text-main)] group-hover:text-[var(--store-primary)]'}`}>
                                            {cat}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="w-full h-px bg-[var(--store-border)]" />
                </>
            );
        }

        // ==========================================
        // 🌟 RENDERIZADO: TEMA 1 - PREZISO UNIVERSAL (CLASSIC)
        // ==========================================
        return (
            <>
                <RestaurantScheduleBanner
                    storeHours={props.store.store_hours}
                    storeType={props.store.store_type}
                />

                {/* 1. TOP BAR PRIMARIA (Ticker Dinámico Alimentado por Datos Reales) */}
                <div className="bg-[var(--store-primary)] text-[var(--store-primary-text)] px-3.5 md:px-8 py-2 flex items-center justify-between gap-2 text-[9px] md:text-[10px] font-bold uppercase tracking-wider md:tracking-widest z-50 relative">
                    <div className="hidden md:block md:flex-1"></div>

                    <ClassicTrustTicker
                        announcements={realAnnouncements}
                        className="md:flex-[2]"
                    />

                    <div className="shrink-0 md:flex-1 flex justify-end pl-2">
                        <button
                            onClick={() => props.setIsRateModalOpen(true)}
                            className="flex items-center gap-1.5 md:gap-2 hover:opacity-70 transition-opacity active:scale-95 group tracking-normal"
                        >
                            <span className="hidden sm:block opacity-80 tracking-wider">{props.isEur ? 'Tasa EUR' : 'Tasa BCV'}</span>
                            <span className="sm:hidden opacity-80 tracking-wider">{props.isEur ? 'EUR' : 'BCV'}</span>
                            <div className="h-2.5 md:h-3 w-px bg-[var(--store-primary-text)]/40"></div>
                            <div className="flex items-baseline pt-px border-b border-[var(--store-primary-text)]/30 group-hover:border-[var(--store-primary-text)]/70 transition-colors pb-px leading-none">
                                <span className="mr-0.5 select-none font-sans text-[9px] md:text-[10px] opacity-80">
                                    Bs.
                                </span>
                                <span className="tabular-nums text-[11px] md:text-xs tracking-tight">
                                    {Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.activeRate)}
                                </span>
                            </div>
                        </button>
                    </div>
                </div>

                {/* 2. DESKTOP: HEADER STICKY FLUIDO (Hijo directo del fragmento: flota en todo el catálogo) */}
                <div className={`hidden md:block sticky top-0 z-40 bg-[var(--store-bg)]/95 backdrop-blur-xl border-b border-[var(--store-border)]/30 transition-transform duration-300 ease-out will-change-transform ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>
                    <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-3.5 md:py-4 flex items-center justify-between gap-8">
                        <LogoBlock />
                        <div className="flex-1 max-w-2xl xl:max-w-3xl justify-center flex">
                            {renderSearchBlock(false, 'w-full')}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            <IconsBlock />
                        </div>
                    </div>
                    <div className="max-w-[1500px] mx-auto px-4 md:px-8 pb-2.5 pt-1 flex justify-center border-t border-[var(--store-border)]/20">
                        <CategoriesBlock />
                    </div>
                </div>

                {/* 3. MÓVIL: FILA DE LOGO E ICONOS (Flujo natural: desaparece al hacer scroll) */}
                <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[var(--store-bg)] relative z-30">
                    <LogoBlock />
                    <div className="flex items-center gap-1.5">
                        <IconsBlock />
                    </div>
                </div>

                {/* 4. HERO BANNER (100% Nítido, Sin Degradado Inferior y Sin Recorte Superior) */}
                {(liveTheme.layout?.hero_desktop_url || props.store.hero_url || liveTheme.layout?.hero_mobile_url) && (
                    <div className="w-full bg-[var(--store-bg)] flex justify-center overflow-hidden relative z-20">
                        <div className="relative w-full">
                            {/* Versión Desktop */}
                            {(liveTheme.layout?.hero_desktop_url || props.store.hero_url) && (
                                <div className="hidden md:block w-full">
                                    <Image
                                        src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)}
                                        alt="Banner de escritorio"
                                        width={1920}
                                        height={600}
                                        className="w-full h-auto block"
                                        priority
                                    />
                                </div>
                            )}

                            {/* Versión Móvil (Proporción 4:5 o 3:2 íntegra de arriba a abajo) */}
                            <div className="block md:hidden w-full">
                                {liveTheme.layout?.hero_mobile_url ? (
                                    <div className={`relative w-full ${mobileAspectClass} overflow-hidden`}>
                                        <Image
                                            src={getOptimizedUrl(liveTheme.layout.hero_mobile_url)}
                                            alt="Portada móvil"
                                            fill
                                            style={{ objectPosition: mobileObjectPosition }} className="object-cover"
                                            priority
                                        />
                                    </div>
                                ) : (liveTheme.layout?.hero_desktop_url || props.store.hero_url) ? (
                                    <Image
                                        src={getOptimizedUrl(liveTheme.layout?.hero_desktop_url || props.store.hero_url)}
                                        alt="Banner móvil legacy"
                                        width={1920}
                                        height={600}
                                        className="w-full h-auto block"
                                        priority
                                    />
                                ) : null}
                            </div>
                            <HeroInteractiveCtaOverlay />
                        </div>
                    </div>
                )}

                {/* 5. MÓVIL: STICKY BUSCADOR Y CATEGORÍAS (Hijo directo del fragmento: flota en todo el catálogo) */}
                <div className={`block md:hidden sticky top-0 z-40 bg-[var(--store-bg)]/95 backdrop-blur-xl border-b border-[var(--store-border)]/30 transition-transform duration-300 ease-out will-change-transform ${props.isStickyVisible ? 'translate-y-0' : '-translate-y-full'}`}>
                    <div className="flex w-full px-4 pt-3 pb-1">
                        {renderSearchBlock(false, 'w-full')}
                    </div>
                    <div className="max-w-[1500px] mx-auto px-4 pb-2.5 pt-1 flex justify-center">
                        <CategoriesBlock />
                    </div>
                </div>
            </>
        );
    };

    return (
        <StoreHeaderContext.Provider value={headerCtxValue}>
            {renderHeaderLayout()}
        </StoreHeaderContext.Provider>
    );
}

export default memo(StoreHeader);