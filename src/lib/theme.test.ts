import assert from 'node:assert/strict'
import test from 'node:test'
import {
  THEME_STORAGE_KEY,
  readStoredTheme,
  writeStoredTheme,
} from './theme.ts'

function withMockLocalStorage(fn: (store: Map<string, string>) => void): void {
  const originalWindow = (globalThis as { window?: unknown }).window
  const store = new Map<string, string>()
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  }
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mockStorage },
    configurable: true,
    writable: true,
  })
  try {
    fn(store)
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
  }
}

test('readStoredTheme defaults to light when unset or invalid', () => {
  withMockLocalStorage((store) => {
    assert.equal(readStoredTheme(), 'light')
    store.set(THEME_STORAGE_KEY, 'sepia')
    assert.equal(readStoredTheme(), 'light')
    store.set(THEME_STORAGE_KEY, '')
    assert.equal(readStoredTheme(), 'light')
  })
})

test('writeStoredTheme persists dark and light modes', () => {
  withMockLocalStorage((store) => {
    writeStoredTheme('dark')
    assert.equal(store.get(THEME_STORAGE_KEY), 'dark')
    assert.equal(readStoredTheme(), 'dark')

    writeStoredTheme('light')
    assert.equal(store.get(THEME_STORAGE_KEY), 'light')
    assert.equal(readStoredTheme(), 'light')
  })
})
