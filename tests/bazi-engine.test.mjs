import assert from 'node:assert/strict'
import test from 'node:test'
import { computeChart } from '../js/bazi-engine.js'

function chart(birthDateTime, fields = {}) {
  return computeChart({ birthDateTime, gender: 'male', ...fields })
}

function fourPillars(result) {
  return ['year', 'month', 'day', 'hour'].map(key => result.pillars[key].ganZhi).join(' ')
}

const goldenCharts = [
  ['1949-10-01 12:00', '己丑 癸酉 甲子 庚午'],
  ['2000-01-01 12:00', '己卯 丙子 戊午 戊午'],
  ['2024-02-10 12:00', '甲辰 丙寅 甲辰 庚午'],
  ['1995-06-15 08:30', '乙亥 壬午 丁丑 甲辰'],
  ['2026-12-17 20:30', '丙午 庚子 乙丑 丙戌'],
]

for (const [birth, expected] of goldenCharts) {
  test(`golden chart for ${birth}`, () => {
    assert.equal(fourPillars(chart(birth)), expected)
  })
}

test('day master, hidden stems, Ten Gods and unweighted element counts', () => {
  const result = chart('2024-02-10 12:00')
  assert.deepEqual(result.dayMaster, { stem: '甲', element: '木', polarity: 'yang' })
  assert.deepEqual(Object.values(result.pillars).map(pillar => pillar.tenGod), ['比肩', '食神', '比肩', '七杀'])
  assert.deepEqual(result.pillars.day.hiddenStems, [
    { stem: '戊', element: '土', tenGod: '偏财' },
    { stem: '乙', element: '木', tenGod: '劫财' },
    { stem: '癸', element: '水', tenGod: '正印' },
  ])
  assert.deepEqual(result.fiveElements, {
    visible: { 木: 3, 火: 2, 土: 2, 金: 1, 水: 0 },
    hidden: { 木: 3, 火: 2, 土: 4, 金: 0, 水: 2 },
  })
})

test('Li Chun changes year and month together at the solar boundary', () => {
  const before = chart('2024-02-04 16:26:00')
  const after = chart('2024-02-04 16:28:00')
  assert.equal(fourPillars(before), '癸卯 乙丑 戊戌 庚申')
  assert.equal(fourPillars(after), '甲辰 丙寅 戊戌 庚申')
  const lichun = after.solarTerms.previousJie
  assert.equal(lichun.name, '立春')
  assert.equal(lichun.longitude, 315)
  assert.ok(Math.abs(Date.parse(lichun.dateTimeUtc) - Date.parse('2024-02-04T08:27:00Z')) <= 60_000)
  const boundary = chart(lichun.dateTimeUtc, { gender: 'female' })
  assert.equal(boundary.pillars.year.ganZhi, '甲辰')
  assert.equal(boundary.pillars.month.ganZhi, '丙寅')
  assert.equal(boundary.luck.startAgeYears, 0)
  assert.equal(before.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.term.name, '立春')
  assert.ok(before.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.minutesFromBoundary < 0)
  assert.ok(after.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.minutesFromBoundary > 0)
})

test('Jing Zhe changes the month; Yu Shui and the 0° spring equinox do not', () => {
  const before = chart('2024-03-05 10:21')
  const after = chart('2024-03-05 10:24')
  assert.equal(fourPillars(before), '甲辰 丙寅 戊辰 丁巳')
  assert.equal(fourPillars(after), '甲辰 丁卯 戊辰 丁巳')
  assert.equal(before.solarTerms.nextJie.name, '惊蛰')
  assert.equal(after.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.term.name, '惊蛰')
  assert.equal(chart('2024-02-19 12:12').pillars.month.ganZhi, '丙寅')
  const rain = chart('2024-02-19 12:14')
  assert.equal(rain.pillars.month.ganZhi, '丙寅')
  assert.equal(rain.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.term.isJie, false)
  assert.equal(chart('2024-03-20 11:05').pillars.month.ganZhi, '丁卯')
  const equinox = chart('2024-03-20 11:08')
  assert.equal(equinox.pillars.month.ganZhi, '丁卯')
  assert.equal(equinox.warnings.find(w => w.code === 'NEAR_SOLAR_TERM')?.term.longitude, 0)
})

test('late Zi rollover changes the day stem used for the hour stem', () => {
  assert.equal(fourPillars(chart('2024-02-10 23:30')), '甲辰 丙寅 甲辰 甲子')
  const options = { lateZiHour: 'nextDay' }
  assert.equal(fourPillars(chart('2024-02-10 22:59:59.999', { options })), '甲辰 丙寅 甲辰 乙亥')
  const at23 = chart('2024-02-10 23:00:00', { options })
  assert.equal(fourPillars(at23), '甲辰 丙寅 乙巳 丙子')
  assert.deepEqual(at23.warnings.map(w => w.code), ['NEAR_HOUR_BOUNDARY', 'NEAR_DAY_BOUNDARY'])
  const atMidnight = chart('2024-02-11 00:00')
  assert.equal(fourPillars(atMidnight), fourPillars(at23))
  assert.deepEqual(atMidnight.warnings.map(w => w.code), ['NEAR_DAY_BOUNDARY'])
})

test('equation of time shifts the hour even at the zone meridian', () => {
  const civil = chart('2024-02-10 11:10')
  const solar = chart('2024-02-10 11:10', { longitude: 120 })
  assert.equal(civil.pillars.hour.ganZhi, '庚午')
  assert.equal(solar.pillars.hour.ganZhi, '己巳')
  assert.equal(solar.time.longitudeMinutes, 0)
  assert.ok(Math.abs(solar.time.equationOfTimeMinutes - (-14.17)) < 0.2)
  assert.match(solar.time.pillarDateTime, /^2024-02-10T10:55:/)
  assert.ok(solar.warnings.some(w => w.code === 'NEAR_HOUR_BOUNDARY'))
})

test('longitude plus equation of time can cross midnight; solar time can be disabled', () => {
  const corrected = chart('2024-02-10 00:30', { longitude: 105 })
  assert.equal(fourPillars(corrected), '甲辰 丙寅 癸卯 壬子')
  assert.equal(corrected.time.longitudeMinutes, -60)
  assert.match(corrected.time.pillarDateTime, /^2024-02-09T23:15:/)
  const disabled = chart('2024-02-10 00:30', { longitude: 105, options: { trueSolarTime: false } })
  assert.equal(fourPillars(disabled), '甲辰 丙寅 甲辰 甲子')
  const nextDay = chart('2024-02-10 00:30', { longitude: 105, options: { lateZiHour: 'nextDay' } })
  assert.equal(fourPillars(nextDay), fourPillars(disabled))
})

test('explicit offsets preserve the instant and solar terms while setting the civil clock', () => {
  const civil = chart('2024-02-04T16:28:00+08:00')
  const utc = chart('2024-02-04T08:28:00Z')
  assert.equal(civil.time.birthDateTimeUtc, utc.time.birthDateTimeUtc)
  assert.deepEqual(civil.solarTerms, utc.solarTerms)
  assert.equal(civil.pillars.year.ganZhi, utc.pillars.year.ganZhi)
  assert.notEqual(civil.pillars.hour.ganZhi, utc.pillars.hour.ganZhi)
  const solarFromCivil = chart('2024-02-04T16:28:00+08:00', { longitude: 105 })
  const solarFromUtc = chart('2024-02-04T08:28:00Z', { longitude: 105 })
  assert.equal(solarFromCivil.time.pillarDateTime, solarFromUtc.time.pillarDateTime)
  assert.equal(fourPillars(solarFromCivil), fourPillars(solarFromUtc))
  assert.equal(civil.luck.startAgeYears, solarFromCivil.luck.startAgeYears)
})

test('luck direction uses year polarity and gender; the first decade steps from the month', () => {
  for (const [birth, gender, direction, reference, first, second] of [
    ['2024-02-10 12:00', 'male', 'forward', '惊蛰', '丁卯', '戊辰'],
    ['2024-02-10 12:00', 'female', 'reverse', '立春', '乙丑', '甲子'],
    ['1995-06-15 08:30', 'male', 'reverse', '芒种', '辛巳', '庚辰'],
    ['1995-06-15 08:30', 'female', 'forward', '小暑', '癸未', '甲申'],
  ]) {
    const { time, luck } = chart(birth, { gender })
    assert.equal(luck.direction, direction)
    assert.equal(luck.referenceJie.name, reference)
    const elapsed = direction === 'forward'
      ? Date.parse(luck.referenceJie.dateTimeUtc) - Date.parse(time.birthDateTimeUtc)
      : Date.parse(time.birthDateTimeUtc) - Date.parse(luck.referenceJie.dateTimeUtc)
    assert.ok(elapsed > 0)
    assert.equal(luck.startAgeYears, elapsed / 86_400_000 / 3)
    assert.equal(luck.decades.length, 10)
    assert.equal(luck.decades[0].pillar.ganZhi, first)
    assert.equal(luck.decades[1].pillar.ganZhi, second)
    assert.equal(luck.decades[0].startAgeYears, luck.startAgeYears)
    for (const [index, decade] of luck.decades.entries()) {
      assert.ok(Math.abs(decade.endAgeYears - decade.startAgeYears - 10) < 1e-12)
      if (index > 0) assert.equal(luck.decades[index - 1].endAgeYears, decade.startAgeYears)
    }
  }
})

test('annual luck follows Li Chun year labels and repeats after 60 years', () => {
  const { annual } = chart('2024-01-15 12:00').luck
  assert.equal(annual[0].year, 2023)
  assert.equal(annual[0].pillar.ganZhi, '癸卯')
  assert.equal(annual[1].year, 2024)
  assert.equal(annual[1].pillar.ganZhi, '甲辰')
  assert.equal(annual[61].year, 2084)
  assert.equal(annual[61].pillar.ganZhi, '甲辰')
})

test('range endpoints include all 24 ordered terms and neighboring Jie across New Year', () => {
  const first = chart('1940-01-01 00:00')
  const last = chart('2040-12-31T23:59:59Z')
  assert.equal(first.solarTerms.previousJie.name, '大雪')
  assert.match(first.solarTerms.previousJie.dateTimeUtc, /^1939-/)
  assert.equal(last.solarTerms.nextJie.name, '小寒')
  assert.match(last.solarTerms.nextJie.dateTimeUtc, /^2041-/)
  for (const { solarTerms } of [first, last]) {
    assert.deepEqual(solarTerms.supportedBirthYears, [1940, 2040])
    assert.equal(solarTerms.precisionMinutes, 1)
    assert.equal(solarTerms.terms.length, 24)
    assert.equal(solarTerms.terms.filter(term => term.isJie).length, 12)
    for (let index = 1; index < solarTerms.terms.length; index++) {
      const days = (Date.parse(solarTerms.terms[index].dateTimeUtc) - Date.parse(solarTerms.terms[index - 1].dateTimeUtc)) / 86_400_000
      assert.ok(days > 14 && days < 17)
    }
  }
})

test('invalid dates, offsets, options and longitude are rejected', () => {
  for (const birth of [
    '1939-12-31 12:00', '2041-01-01 00:00', '2001-02-29 12:00', '2024-13-01 12:00',
    '2024-01-01 24:00', '2024-01-01 11:60', '2024-01-01T12:00+24:00',
  ]) {
    assert.throws(() => chart(birth), RangeError)
  }
  assert.throws(() => chart('2024-02-29'), TypeError)
  const valid = '2024-02-29 12:00'
  assert.throws(() => chart(valid, { gender: 'unknown' }), TypeError)
  assert.throws(() => chart(valid, { longitude: 181 }), RangeError)
  assert.throws(() => chart(valid, { longitude: '105' }), RangeError)
  assert.throws(() => chart(valid, { options: { trueSolarTime: true } }), TypeError)
  assert.throws(() => chart(valid, { options: { lateZiHour: 'early' } }), TypeError)
  assert.doesNotThrow(() => chart(valid, { longitude: 0 }))
})

test('the same immutable input gives independent, JSON-serializable charts', () => {
  const input = Object.freeze({
    birthDateTime: '2024-02-29T12:00-00:00',
    gender: 'female',
    longitude: 0,
    options: Object.freeze({ lateZiHour: 'nextDay' }),
  })
  const result = computeChart(input)
  const snapshot = JSON.parse(JSON.stringify(result))
  assert.deepEqual(result, snapshot)
  result.pillars.day.ganZhi = 'changed'
  assert.deepEqual(computeChart(input), snapshot)
})
