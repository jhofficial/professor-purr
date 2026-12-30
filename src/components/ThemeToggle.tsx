import { Moon, Sun } from 'lucide-react'
import type { ThemeMode } from '../lib/theme.ts'

interface ThemeToggleProps {
  theme: ThemeMode
  onToggle: () => void
  className?: string
}

export function ThemeToggle({
  theme,
  onToggle,
  className = '',
}: ThemeToggleProps) {
  const isDark = theme === 'dark'
  const label = isDark ? 'Switch to light mode' : 'Switch to cozy dark mode'

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      onClick={onToggle}
      className={`inline-flex items-center justify-center rounded-lg border-2 border-border-ink bg-inset p-1.5 min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 text-ink hover:bg-hover transition cursor-pointer ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#E8B960]" />
      ) : (
        <Moon className="h-4 w-4 text-sage" />
      )}
    </button>
  )
}
