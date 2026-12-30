import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeRoute, resolveRouteForAuth } from './routes.ts'

test('normalizeRoute maps known and unknown paths cleanly', () => {
  assert.equal(normalizeRoute('/'), '/')
  assert.equal(normalizeRoute(''), '/')
  assert.equal(normalizeRoute('/app'), '/app')
  assert.equal(normalizeRoute('/app/'), '/app')
  assert.equal(normalizeRoute('/app/village'), '/app')
  assert.equal(normalizeRoute('/login'), '/login')
  assert.equal(normalizeRoute('/login/'), '/login')
  assert.equal(normalizeRoute('/login/callback'), '/login')
  assert.equal(normalizeRoute('/unknown'), '/')
})

test('resolveRouteForAuth redirects based on auth state', () => {
  assert.equal(resolveRouteForAuth('/', true), '/app')
  assert.equal(resolveRouteForAuth('/login', true), '/app')
  assert.equal(resolveRouteForAuth('/app', true), '/app')

  assert.equal(resolveRouteForAuth('/', false), '/')
  assert.equal(resolveRouteForAuth('/login', false), '/login')
  assert.equal(resolveRouteForAuth('/app', false), '/')
})
