import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const en = JSON.parse(readFileSync(new URL('../../i18n/en.json', import.meta.url), 'utf8'))

test('the provider and detail options read On, Auto and Off', () => {
  assert.deepEqual(['on', 'auto', 'off'].map(value => en[`mode.${value}`]), ['On', 'Auto', 'Off'])
})

test('the 5-hour window options read Full, Gauge and Off', () => {
  assert.deepEqual(['full', 'bar', 'off'].map(value => en[`session.${value}`]), ['Full', 'Gauge', 'Off'])
})
