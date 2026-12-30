import type { CSSProperties } from 'react'
import { normalizeCatBreed, type CatBreed } from '../lib/village.ts'

interface BuildingSpriteProps {
  type: string
  className?: string
}

interface CatSpriteProps {
  breed?: string | null
  className?: string
  style?: CSSProperties
}

interface CatPalette {
  base: string
  earInner: string
  patchPrimary: string
  patchSecondary: string
  muzzle?: string
  chest?: string
  eyes: string
  blush: string
  nose: string
  paws: string
  tail: string
  tailTip?: string
  outline: string
}

const BREED_PALETTES: Record<CatBreed, CatPalette> = {
  cream: {
    base: '#FFFDF8',
    earInner: '#E7A599',
    patchPrimary: '#D99B52',
    patchSecondary: '#C86D51',
    eyes: '#2C241E',
    blush: '#E7A599',
    nose: '#C86D51',
    paws: '#EFE3CE',
    tail: '#D99B52',
    outline: '#2C241E',
  },
  tuxedo: {
    base: '#2F2A28',
    earInner: '#D7A3A1',
    patchPrimary: '#2F2A28',
    patchSecondary: '#2F2A28',
    muzzle: '#FFFDF8',
    chest: '#FFFDF8',
    eyes: '#E8B960',
    blush: '#8D5C5C',
    nose: '#E7A599',
    paws: '#FFFDF8',
    tail: '#2F2A28',
    tailTip: '#FFFDF8',
    outline: '#1A1512',
  },
  calico: {
    base: '#FFFDF8',
    earInner: '#E7A599',
    patchPrimary: '#D47244',
    patchSecondary: '#3B2F2A',
    eyes: '#2C241E',
    blush: '#E7A599',
    nose: '#C86D51',
    paws: '#FFFDF8',
    tail: '#D47244',
    tailTip: '#3B2F2A',
    outline: '#2C241E',
  },
  ginger: {
    base: '#E08B44',
    earInner: '#F3B89E',
    patchPrimary: '#B86026',
    patchSecondary: '#B86026',
    muzzle: '#FBF0DC',
    chest: '#FBF0DC',
    eyes: '#2C241E',
    blush: '#D86C52',
    nose: '#9E4728',
    paws: '#FBF0DC',
    tail: '#E08B44',
    tailTip: '#B86026',
    outline: '#2C241E',
  },
  russian_blue: {
    base: '#7A8B99',
    earInner: '#C6B0B8',
    patchPrimary: '#5D7384',
    patchSecondary: '#5D7384',
    chest: '#B0C0CC',
    eyes: '#6FA87A',
    blush: '#9EAAB5',
    nose: '#465664',
    paws: '#B0C0CC',
    tail: '#5D7384',
    tailTip: '#B0C0CC',
    outline: '#2C241E',
  },
  siamese: {
    base: '#F4E8D6',
    earInner: '#B48F7E',
    patchPrimary: '#5A4034',
    patchSecondary: '#5A4034',
    muzzle: '#5A4034',
    eyes: '#64A4C8',
    blush: '#C89E8E',
    nose: '#3B2820',
    paws: '#5A4034',
    tail: '#5A4034',
    outline: '#2C241E',
  },
}

export function BuildingSprite({ type, className = 'h-14 w-14' }: BuildingSpriteProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`pixel-art shrink-0 ${className}`}
      aria-hidden="true"
    >
      {type === 'starter_hut' && (
        <>
          <rect x="2" y="13" width="12" height="2" fill="#8BA888" />
          <rect x="10" y="3" width="2" height="3" fill="#8D6E63" />
          <rect x="10" y="2" width="2" height="1" fill="#C86D51" />
          <rect x="2" y="7" width="12" height="1" fill="#2C241E" />
          <rect x="3" y="6" width="10" height="1" fill="#C86D51" />
          <rect x="4" y="5" width="8" height="1" fill="#C86D51" />
          <rect x="5" y="4" width="6" height="1" fill="#D98266" />
          <rect x="6" y="3" width="4" height="1" fill="#D98266" />
          <rect x="3" y="8" width="10" height="5" fill="#EFE3CE" />
          <rect x="3" y="8" width="1" height="5" fill="#2C241E" />
          <rect x="12" y="8" width="1" height="5" fill="#2C241E" />
          <rect x="3" y="13" width="10" height="1" fill="#2C241E" />
          <rect x="7" y="10" width="2" height="3" fill="#7D5A44" />
          <rect x="5" y="9" width="1" height="2" fill="#F2C879" />
          <rect x="10" y="9" width="1" height="2" fill="#F2C879" />
        </>
      )}

      {type === 'library' && (
        <>
          <rect x="1" y="13" width="14" height="2" fill="#8BA888" />
          <rect x="2" y="4" width="12" height="1" fill="#2C241E" />
          <rect x="3" y="3" width="10" height="1" fill="#5F8564" />
          <rect x="4" y="2" width="8" height="1" fill="#5F8564" />
          <rect x="5" y="1" width="6" height="1" fill="#7CA081" />
          <rect x="2" y="5" width="12" height="8" fill="#F5EBDC" />
          <rect x="2" y="5" width="1" height="8" fill="#2C241E" />
          <rect x="13" y="5" width="1" height="8" fill="#2C241E" />
          <rect x="2" y="13" width="12" height="1" fill="#2C241E" />
          {/* Bookshelf stripe */}
          <rect x="4" y="6" width="2" height="2" fill="#C86D51" />
          <rect x="7" y="6" width="2" height="2" fill="#5F8564" />
          <rect x="10" y="6" width="2" height="2" fill="#D99B52" />
          <rect x="4" y="9" width="2" height="2" fill="#5C8D96" />
          <rect x="10" y="9" width="2" height="2" fill="#C86D51" />
          {/* Arch door */}
          <rect x="7" y="10" width="2" height="3" fill="#7D5A44" />
          <rect x="7" y="9" width="2" height="1" fill="#9E765B" />
        </>
      )}

      {type === 'bakery' && (
        <>
          <rect x="1" y="13" width="14" height="2" fill="#8BA888" />
          <rect x="11" y="2" width="1" height="1" fill="#EFE8DC" />
          <rect x="12" y="1" width="1" height="1" fill="#EFE8DC" />
          <rect x="11" y="3" width="2" height="2" fill="#8D6E63" />
          <rect x="2" y="5" width="12" height="2" fill="#D99B52" />
          <rect x="2" y="4" width="12" height="1" fill="#2C241E" />
          <rect x="2" y="7" width="12" height="6" fill="#FFF7EB" />
          <rect x="2" y="7" width="1" height="6" fill="#2C241E" />
          <rect x="13" y="7" width="1" height="6" fill="#2C241E" />
          <rect x="2" y="13" width="12" height="1" fill="#2C241E" />
          {/* Striped awning */}
          <rect x="2" y="7" width="2" height="2" fill="#C86D51" />
          <rect x="4" y="7" width="2" height="2" fill="#FAF6EE" />
          <rect x="6" y="7" width="2" height="2" fill="#C86D51" />
          <rect x="8" y="7" width="2" height="2" fill="#FAF6EE" />
          <rect x="10" y="7" width="2" height="2" fill="#C86D51" />
          <rect x="12" y="7" width="2" height="2" fill="#FAF6EE" />
          {/* Bread window + door */}
          <rect x="4" y="10" width="3" height="2" fill="#F2C879" />
          <rect x="5" y="11" width="1" height="1" fill="#B57233" />
          <rect x="9" y="10" width="2" height="3" fill="#7D5A44" />
        </>
      )}

      {type === 'garden' && (
        <>
          <rect x="1" y="12" width="14" height="3" fill="#8BA888" />
          {/* Raised wood beds */}
          <rect x="2" y="9" width="5" height="4" fill="#A47551" />
          <rect x="2" y="13" width="5" height="1" fill="#2C241E" />
          <rect x="3" y="10" width="3" height="2" fill="#5D4037" />
          <rect x="9" y="9" width="5" height="4" fill="#A47551" />
          <rect x="9" y="13" width="5" height="1" fill="#2C241E" />
          <rect x="10" y="10" width="3" height="2" fill="#5D4037" />
          {/* Stems & blossoms */}
          <rect x="3" y="6" width="1" height="4" fill="#46684A" />
          <rect x="5" y="7" width="1" height="3" fill="#46684A" />
          <rect x="10" y="6" width="1" height="4" fill="#46684A" />
          <rect x="12" y="5" width="1" height="5" fill="#46684A" />
          <rect x="2" y="5" width="3" height="2" fill="#C86D51" />
          <rect x="3" y="5" width="1" height="1" fill="#F2C879" />
          <rect x="5" y="6" width="2" height="2" fill="#5F8564" />
          <rect x="9" y="5" width="3" height="2" fill="#E8B960" />
          <rect x="10" y="5" width="1" height="1" fill="#FAF6EE" />
          <rect x="11" y="4" width="3" height="2" fill="#D98266" />
          {/* Center tiny trellis */}
          <rect x="7" y="4" width="2" height="9" fill="#7D5A44" />
          <rect x="6" y="4" width="4" height="1" fill="#2C241E" />
          <rect x="7" y="6" width="2" height="1" fill="#5F8564" />
          <rect x="7" y="9" width="2" height="1" fill="#5F8564" />
        </>
      )}

      {type === 'observatory' && (
        <>
          <rect x="1" y="13" width="14" height="2" fill="#8BA888" />
          {/* Dome */}
          <rect x="5" y="2" width="6" height="1" fill="#2C241E" />
          <rect x="4" y="3" width="8" height="2" fill="#5C8D96" />
          <rect x="3" y="5" width="10" height="2" fill="#4C7780" />
          <rect x="6" y="3" width="2" height="1" fill="#89B6BE" />
          {/* Telescope slit */}
          <rect x="9" y="3" width="3" height="1" fill="#2C241E" />
          <rect x="12" y="2" width="2" height="1" fill="#D99B52" />
          <rect x="13" y="1" width="1" height="1" fill="#F2C879" />
          {/* Tower base */}
          <rect x="4" y="7" width="8" height="6" fill="#EFE8DC" />
          <rect x="4" y="7" width="1" height="6" fill="#2C241E" />
          <rect x="11" y="7" width="1" height="6" fill="#2C241E" />
          <rect x="3" y="7" width="10" height="1" fill="#2C241E" />
          <rect x="4" y="13" width="8" height="1" fill="#2C241E" />
          <rect x="7" y="9" width="2" height="2" fill="#F2C879" />
          <rect x="7" y="11" width="2" height="2" fill="#7D5A44" />
        </>
      )}

      {type === 'fish_pond' && (
        <>
          <rect x="1" y="13" width="14" height="2" fill="#8BA888" />
          {/* Stone rim */}
          <rect x="3" y="5" width="10" height="1" fill="#8D857B" />
          <rect x="2" y="6" width="12" height="6" fill="#A69E92" />
          <rect x="3" y="12" width="10" height="1" fill="#2C241E" />
          {/* Water */}
          <rect x="3" y="6" width="10" height="5" fill="#5C8D96" />
          <rect x="4" y="7" width="8" height="4" fill="#6BA1AB" />
          {/* Ripples & lily pad */}
          <rect x="4" y="7" width="2" height="1" fill="#A8D1D8" />
          <rect x="9" y="10" width="2" height="1" fill="#A8D1D8" />
          <rect x="10" y="7" width="2" height="2" fill="#5F8564" />
          {/* Koi fish */}
          <rect x="5" y="9" width="3" height="1" fill="#C86D51" />
          <rect x="4" y="8" width="1" height="1" fill="#F2C879" />
          <rect x="7" y="8" width="1" height="1" fill="#FAF6EE" />
        </>
      )}

      {(type === 'empty' ||
        ![
          'starter_hut',
          'library',
          'bakery',
          'garden',
          'observatory',
          'fish_pond',
        ].includes(type)) && (
        <>
          <rect x="2" y="10" width="12" height="4" fill="#DCE5D5" />
          <rect x="3" y="9" width="10" height="4" fill="#E8E1CF" />
          {/* Corner wooden stakes */}
          <rect x="2" y="7" width="1" height="4" fill="#7D5A44" />
          <rect x="13" y="7" width="1" height="4" fill="#7D5A44" />
          <rect x="2" y="11" width="1" height="3" fill="#2C241E" />
          <rect x="13" y="11" width="1" height="3" fill="#2C241E" />
          {/* Tiny grass tufts */}
          <rect x="5" y="10" width="1" height="1" fill="#5F8564" />
          <rect x="6" y="11" width="1" height="1" fill="#5F8564" />
          <rect x="10" y="10" width="1" height="1" fill="#5F8564" />
          <rect x="9" y="11" width="1" height="1" fill="#8BA888" />
          {/* Dotted build mark */}
          <rect x="7" y="7" width="2" height="1" fill="#A47551" />
          <rect x="7" y="6" width="1" height="3" fill="#A47551" />
        </>
      )}
    </svg>
  )
}

export function CatSprite({
  breed,
  className = 'h-8 w-8',
  style,
}: CatSpriteProps) {
  const key = normalizeCatBreed(breed)
  const p = BREED_PALETTES[key]

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`pixel-art shrink-0 ${className}`}
      style={style}
      aria-hidden="true"
    >
      {/* Ears */}
      <rect x="3" y="2" width="2" height="2" fill={key === 'siamese' ? p.patchPrimary : p.outline} />
      <rect x="4" y="3" width="1" height="1" fill={p.earInner} />
      <rect x="11" y="2" width="2" height="2" fill={key === 'siamese' ? p.patchPrimary : p.outline} />
      <rect x="11" y="3" width="1" height="1" fill={p.earInner} />
      {/* Head outline */}
      <rect x="3" y="4" width="10" height="1" fill={p.outline} />
      <rect x="2" y="5" width="1" height="5" fill={p.outline} />
      <rect x="13" y="5" width="1" height="5" fill={p.outline} />
      <rect x="3" y="10" width="10" height="1" fill={p.outline} />
      {/* Head fill */}
      <rect x="3" y="5" width="10" height="5" fill={p.base} />
      {/* Coat markings */}
      {key === 'cream' && (
        <>
          <rect x="3" y="5" width="3" height="2" fill={p.patchPrimary} />
          <rect x="11" y="5" width="2" height="1" fill={p.patchSecondary} />
        </>
      )}
      {key === 'calico' && (
        <>
          <rect x="3" y="5" width="4" height="2" fill={p.patchPrimary} />
          <rect x="10" y="5" width="3" height="3" fill={p.patchSecondary} />
        </>
      )}
      {key === 'ginger' && (
        <>
          <rect x="6" y="5" width="1" height="2" fill={p.patchPrimary} />
          <rect x="8" y="5" width="1" height="2" fill={p.patchPrimary} />
          <rect x="10" y="5" width="1" height="2" fill={p.patchPrimary} />
        </>
      )}
      {key === 'russian_blue' && (
        <>
          <rect x="3" y="5" width="10" height="1" fill={p.patchPrimary} />
        </>
      )}
      {key === 'siamese' && (
        <>
          <rect x="3" y="5" width="2" height="1" fill={p.patchPrimary} />
          <rect x="11" y="5" width="2" height="1" fill={p.patchPrimary} />
          <rect x="4" y="6" width="8" height="4" fill={p.muzzle} />
        </>
      )}
      {key === 'tuxedo' && (
        <>
          <rect x="6" y="8" width="4" height="2" fill={p.muzzle} />
          <rect x="7" y="7" width="2" height="1" fill={p.muzzle} />
        </>
      )}
      {key === 'ginger' && (
        <rect x="6" y="8" width="4" height="2" fill={p.muzzle} />
      )}
      {/* Eyes, cheeks & nose */}
      <rect x="5" y="7" width="1" height="1" fill={p.eyes} />
      <rect x="10" y="7" width="1" height="1" fill={p.eyes} />
      <rect x="4" y="8" width="1" height="1" fill={p.blush} />
      <rect x="11" y="8" width="1" height="1" fill={p.blush} />
      <rect x="7" y="8" width="2" height="1" fill={p.nose} />
      {/* Body */}
      <rect x="4" y="11" width="8" height="3" fill={p.base} />
      {p.chest && <rect x="6" y="11" width="4" height="2" fill={p.chest} />}
      {key === 'calico' && <rect x="4" y="11" width="3" height="2" fill={p.patchSecondary} />}
      {key === 'ginger' && (
        <>
          <rect x="4" y="12" width="2" height="1" fill={p.patchPrimary} />
          <rect x="10" y="12" width="2" height="1" fill={p.patchPrimary} />
        </>
      )}
      <rect x="3" y="11" width="1" height="3" fill={p.outline} />
      <rect x="12" y="11" width="1" height="3" fill={p.outline} />
      <rect x="4" y="14" width="8" height="1" fill={p.outline} />
      {/* Tail */}
      <rect x="13" y="12" width="1" height="1" fill={p.tail} />
      <rect x="14" y="10" width="1" height="2" fill={p.tailTip ?? p.tail} />
      {/* Tiny paws */}
      <rect x="5" y="13" width="2" height="1" fill={p.paws} />
      <rect x="9" y="13" width="2" height="1" fill={p.paws} />
    </svg>
  )
}
