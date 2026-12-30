import assert from 'node:assert/strict'
import test from 'node:test'
import {
  playCompletionChime,
  readSoundMuted,
  unlockAudioContext,
  writeSoundMuted,
} from './sound.ts'

test('sound utilities fail safely outside a browser environment', () => {
  assert.equal(readSoundMuted(), false)
  assert.doesNotThrow(() => writeSoundMuted(true))
  assert.doesNotThrow(() => unlockAudioContext())
  assert.equal(playCompletionChime(true), false)
  assert.equal(playCompletionChime(false), false)
})
