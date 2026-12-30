import { Heart, Sparkles } from 'lucide-react'

export type CatBubblePlacement =
  | 'bottom-left'
  | 'top-left'
  | 'top-right'
  | 'top-center'

interface CatSpeechBubbleProps {
  text: string
  placement?: CatBubblePlacement
  className?: string
}

const POSITION_CLASSES: Record<CatBubblePlacement, string> = {
  'bottom-left': 'top-full left-0 mt-2.5',
  'top-left': 'bottom-full left-0 mb-2.5',
  'top-right': 'bottom-full right-0 mb-2.5',
  'top-center': 'bottom-full left-1/2 -translate-x-1/2 mb-2.5',
}

const NOTCH_CLASSES: Record<CatBubblePlacement, string> = {
  'bottom-left':
    '-top-[5px] left-4 border-l-2 border-t-2',
  'top-left':
    '-bottom-[5px] left-4 border-r-2 border-b-2',
  'top-right':
    '-bottom-[5px] right-4 border-r-2 border-b-2',
  'top-center':
    '-bottom-[5px] left-1/2 -translate-x-1/2 border-r-2 border-b-2',
}

export function CatSpeechBubble({
  text,
  placement = 'top-left',
  className = '',
}: CatSpeechBubbleProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none absolute z-30 w-max max-w-[min(230px,calc(100vw-2rem))] rounded-xl border-2 border-border-ink bg-card px-3 py-1.5 text-left text-[11px] font-semibold leading-snug text-ink shadow-[2px_2px_0px_var(--shadow-ink)] whitespace-normal break-words cat-bubble-pop ${POSITION_CLASSES[placement]} ${className}`}
    >
      <span>{text}</span>
      <span
        aria-hidden="true"
        className={`absolute h-2 w-2 rotate-45 border-border-ink bg-card ${NOTCH_CLASSES[placement]}`}
      />
    </div>
  )
}

interface FloatingHeartsProps {
  burstKey: number
}

export function FloatingHearts({ burstKey }: FloatingHeartsProps) {
  if (burstKey <= 0) return null

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible z-20"
    >
      <Heart
        className="cat-heart-float absolute left-1/2 top-0 -ml-2 h-3.5 w-3.5 text-terra fill-terra"
        style={{ animationDelay: '0ms' }}
      />
      <Sparkles
        className="cat-heart-float absolute left-1/4 top-1 h-3 w-3 text-[#D99B52]"
        style={{ animationDelay: '90ms' }}
      />
      <Heart
        className="cat-heart-float absolute right-1/4 top-1 h-2.5 w-2.5 text-terra fill-terra"
        style={{ animationDelay: '160ms' }}
      />
    </div>
  )
}
