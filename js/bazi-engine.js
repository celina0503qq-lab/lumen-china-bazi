/**
 * Browser ES module. In Node, use 22.7+ for ES module detection without package.json.
 *
 * computeChart({ birthDateTime, gender, longitude?, options? }) returns JSON-ready data.
 * birthDateTime: YYYY-MM-DD HH:mm[:ss[.SSS]] (or T), optionally with Z or ±HH:mm.
 * An omitted offset means fixed UTC+08:00. Use an explicit offset for local DST
 * or historical zone rules. Supported Gregorian birth years: 1940–2040 inclusive.
 * gender: "female" or "male". longitude: degrees east, from -180 to 180.
 * A supplied longitude enables apparent solar time for day and hour by default.
 * options.trueSolarTime: boolean, requires longitude when enabled.
 * options.lateZiHour: "midnight" (default) or "nextDay". The day pillar and
 * the day stem used to derive the hour stem roll together at 00:00 or 23:00.
 *
 * Solar terms are apparent geocentric crossings at 15° intervals, estimated to
 * about one minute. UTC timestamps retain seconds so callers can reproduce the
 * engine's comparisons. Before UTC existed they represent UT1 approximately.
 * Warnings flag births within five minutes of a solar term or a clock boundary.
 * Five-element counts are unweighted: eight visible characters, with a separate
 * count for all hidden stems. Luck ages are fractional, using three days per year.
 * The ten decade intervals include their start age and exclude their end age.
 * Annual rows are labeled by their Gregorian Li Chun year, starting at birth.
 * time.pillarDateTime is the wall clock used for day/hour, with no UTC suffix.
 */

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const J2000_NOON_MS = Date.UTC(2000, 0, 1, 12)
const DAY_CYCLE_ANCHOR_MS = Date.UTC(2000, 0, 1)
const FIRST_YEAR = 1940
const LAST_YEAR = 2040
const WARNING_MINUTES = 5
const RAD = Math.PI / 180
const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const ELEMENTS = '木火土金水'
const BRANCH_ELEMENTS = '水土木木土火火土金金土水'
const HIDDEN_STEMS = ['癸', '己癸辛', '甲丙戊', '乙', '戊乙癸', '丙戊庚', '丁己', '己丁乙', '庚壬戊', '辛', '戊辛丁', '壬甲']
const TEN_GODS = [
  ['比肩', '劫财'], ['食神', '伤官'], ['偏财', '正财'], ['七杀', '正官'], ['偏印', '正印'],
]

// Each month starts with a 节; its 中气 follows without changing the month pillar.
const SOLAR_TERMS = [
  ['小寒', 285, 5], ['大寒', 300, 20], ['立春', 315, 4], ['雨水', 330, 19],
  ['惊蛰', 345, 6], ['春分', 0, 20], ['清明', 15, 5], ['谷雨', 30, 20],
  ['立夏', 45, 6], ['小满', 60, 21], ['芒种', 75, 6], ['夏至', 90, 21],
  ['小暑', 105, 7], ['大暑', 120, 23], ['立秋', 135, 8], ['处暑', 150, 23],
  ['白露', 165, 8], ['秋分', 180, 23], ['寒露', 195, 8], ['霜降', 210, 23],
  ['立冬', 225, 7], ['小雪', 240, 22], ['大雪', 255, 7], ['冬至', 270, 22],
]

// Numerical ephemeris coefficients only: Bretagnon & Francou (1988),
// VSOP87D.ear, Earth heliocentric longitude. Format is [amplitude, phase, rate]
// in radians, grouped by power of Julian millennia from J2000. For |t| <= 0.061,
// the sum of the absolute amplitudes of the omitted terms is under 0.76″.
// https://ftp.imcce.fr/pub/ephem/planets/vsop87/VSOP87D.ear
const EARTH_LONGITUDE = [
  [
    [1.75347045673, 0, 0],
    [0.03341656456, 4.66925680417, 6283.0758499914],
    [0.00034894275, 4.62610241759, 12566.1516999828],
    [0.00003417571, 2.82886579606, 3.523118349],
    [0.00003497056, 2.74411800971, 5753.3848848968],
    [0.00003135896, 3.62767041758, 77713.7714681205],
    [0.00002676218, 4.41808351397, 7860.4193924392],
    [0.00002342687, 6.13516237631, 3930.2096962196],
    [0.00001273166, 2.03709655772, 529.6909650946],
    [0.00001324292, 0.74246356352, 11506.7697697936],
    [0.00000901855, 2.04505443513, 26.2983197998],
    [0.00001199167, 1.10962944315, 1577.3435424478],
    [0.00000857223, 3.50849156957, 398.1490034082],
    [0.00000779786, 1.17882652114, 5223.6939198022],
    [0.0000099025, 5.23268129594, 5884.9268465832],
    [0.00000753141, 2.53339053818, 5507.5532386674],
    [0.00000505264, 4.58292563052, 18849.2275499742],
    [0.00000492379, 4.20506639861, 775.522611324],
    [0.00000356655, 2.91954116867, 0.0673103028],
    [0.00000284125, 1.89869034186, 796.2980068164],
    [0.0000024281, 0.34481140906, 5486.777843175],
    [0.00000317087, 5.84901952218, 11790.6290886588],
    [0.00000271039, 0.31488607649, 10977.078804699],
    [0.0000020616, 4.80646606059, 2544.3144198834],
    [0.00000205385, 1.86947813692, 5573.1428014331],
    [0.00000202261, 2.45767795458, 6069.7767545534],
    [0.00000126184, 1.0830263021, 20.7753954924],
    [0.00000155516, 0.83306073807, 213.299095438],
    [0.00000115132, 0.64544911683, 0.9803210682],
    [0.00000102851, 0.63599846727, 4694.0029547076],
    [0.00000101724, 4.26679821365, 7.1135470008],
    [0.00000099206, 6.20992940258, 2146.1654164752],
    [0.00000132212, 3.41118275555, 2942.4634232916],
    [0.00000097607, 0.6810127227, 155.4203994342],
    [0.00000085128, 1.29870743025, 6275.9623029906],
    [0.00000074651, 1.75508916159, 5088.6288397668],
    [0.00000101895, 0.97569221824, 15720.8387848784],
    [0.00000084711, 3.67080093025, 71430.69561812909],
    [0.00000073547, 4.67926565481, 801.8209311238],
    [0.00000073874, 3.50319443167, 3154.6870848956],
    [0.00000078756, 3.03698313141, 12036.4607348882],
    [0.00000079637, 1.807913307, 17260.1546546904],
    [0.00000085803, 5.98322631256, 161000.6857376741],
    [0.00000056963, 2.78430398043, 6286.5989683404],
    [0.00000061148, 1.81839811024, 7084.8967811152],
    [0.00000069627, 0.83297596966, 9437.762934887],
    [0.00000056116, 4.38694880779, 14143.4952424306],
    [0.00000062449, 3.97763880587, 8827.3902698748],
    [0.00000051145, 0.28306864501, 5856.4776591154],
    [0.00000055577, 3.47006009062, 6279.5527316424],
    [0.00000041036, 5.36817351402, 8429.2412664666],
    [0.00000051605, 1.33282746983, 1748.016413067],
    [0.00000051992, 0.18914945834, 12139.5535091068],
    [0.00000049, 0.48735065033, 1194.4470102246],
    [0.000000392, 6.16832995016, 10447.3878396044],
    [0.00000035566, 1.77597314691, 6812.766815086],
    [0.0000003677, 6.04133859347, 10213.285546211],
    [0.00000036596, 2.56955238628, 1059.3819301892],
    [0.00000033291, 0.59309499459, 17789.845619785],
    [0.00000035954, 1.70876111898, 2352.8661537718],
    [0.00000040938, 2.39850881707, 19651.048481098],
    [0.00000030047, 2.73975123935, 1349.8674096588],
    [0.00000030412, 0.44294464135, 83996.84731811189],
    [0.00000023663, 0.48473567763, 8031.0922630584],
    [0.00000023574, 2.06527720049, 3340.6124266998],
    [0.00000021089, 4.14825464101, 951.7184062506],
    [0.00000024738, 0.21484762138, 3.5904286518],
    [0.00000025352, 3.16470953405, 4690.4798363586],
    [0.0000002282, 5.22197888032, 4705.7323075436],
    [0.00000021419, 1.42563735525, 16730.4636895958],
    [0.00000021891, 5.55594302562, 553.5694028424],
    [0.00000017481, 4.56052900359, 135.0650800354],
    [0.00000019925, 5.22208471269, 12168.0026965746],
    [0.0000001986, 5.77470167653, 6309.3741697912],
    [0.000000203, 0.37133792946, 283.8593188652],
    [0.00000014421, 4.19315332546, 242.728603974],
    [0.00000016225, 5.98837722564, 11769.8536931664],
    [0.00000015077, 4.19567181073, 6256.7775301916],
    [0.00000019124, 3.82219996949, 23581.2581773176],
    [0.00000018888, 5.38626880969, 149854.40013480789],
    [0.00000014346, 3.72355084422, 38.0276726358],
    [0.00000017898, 2.21490735647, 13367.9726311066],
    [0.00000012054, 2.62229588349, 955.5997416086],
    [0.00000011287, 0.17739328092, 4164.311989613],
    [0.00000013971, 4.40138139996, 6681.2248533996],
    [0.00000013621, 1.88934471407, 7632.9432596502],
    [0.00000012503, 1.13052412208, 5.5229243074],
    [0.00000010498, 5.35909518669, 1592.5960136328],
    [0.00000009803, 0.99947478995, 11371.7046897582],
    [0.0000000922, 4.57138609781, 4292.3308329504],
    [0.00000010327, 6.19982566125, 6438.4962494256],
    [0.00000012003, 1.003514567, 632.7837393132],
    [0.00000010827, 0.32734520222, 103.0927742186],
    [0.00000008356, 4.53902685948, 25132.3033999656],
    [0.00000010005, 6.0291496328, 5746.271337896],
    [0.00000008409, 3.29946744189, 7234.794256242],
    [0.00000008006, 5.82145271907, 28.4491874678],
    [0.00000010523, 0.93871805506, 11926.2544136688],
    [0.00000007686, 3.12142363172, 7238.6755916],
    [0.00000009378, 2.62414241032, 5760.4984318976],
    [0.00000008127, 6.11228001785, 4732.0306273434],
    [0.00000009232, 0.48343968736, 522.5774180938],
    [0.00000009802, 5.24413991147, 27511.4678735372],
    [0.00000007871, 0.99590177926, 5643.1785636774],
    [0.00000008123, 6.2705301365, 426.598190876],
    [0.00000009048, 5.33686335897, 6386.16862421],
    [0.0000000862, 4.16538210888, 7058.5984613154],
    [0.00000006297, 4.71724819317, 6836.6452528338],
    [0.00000007575, 3.97382858911, 11499.6562227928],
    [0.00000007756, 2.95729056763, 23013.5395395872],
    [0.00000007314, 0.60652505806, 11513.8833167944],
    [0.00000005955, 2.87641047971, 6283.14316029419],
    [0.00000006534, 5.79072926033, 18073.7049386502],
    [0.00000007188, 3.99831508699, 74.7815985673],
    [0.00000007346, 4.38582365437, 316.3918696566],
    [0.00000005413, 5.39199024641, 419.4846438752],
    [0.00000005127, 2.36062848786, 10973.55568635],
    [0.00000007056, 0.32258441903, 263.0839233728],
    [0.00000006625, 3.66475158672, 17298.1823273262],
    [0.00000006762, 5.91132535899, 90955.5516944961],
    [0.00000004938, 5.73672165674, 9917.6968745098],
    [0.00000005547, 2.45152597661, 12352.8526045448],
    [0.00000005958, 3.32051344676, 6283.0085396886],
    [0.00000006153, 1.45823331144, 233141.31440436149],
    [0.00000006123, 1.07494905258, 19804.8272915828],
    [0.00000005188, 4.06503864016, 6208.2942514241],
    [0.00000005307, 0.38217636096, 31441.6775697568],
  ],
  [
    [6283.31966747491, 0, 0],
    [0.00206058863, 2.67823455584, 6283.0758499914],
    [0.0000430343, 2.63512650414, 12566.1516999828],
    [0.00000425264, 1.59046980729, 3.523118349],
    [0.00000108977, 2.96618001993, 1577.3435424478],
    [0.00000093478, 2.59212835365, 18849.2275499742],
    [0.00000119261, 5.79557487799, 26.2983197998],
  ],
  [
    [0.0005291887, 0, 0],
    [0.00008719837, 1.07209665242, 6283.0758499914],
  ],
]

function mod(value, divisor) {
  return ((value % divisor) + divisor) % divisor
}

function signedAngle(degrees) {
  return mod(degrees + 180, 360) - 180
}

// Approximate TT−UT1 (seconds) using the NASA eclipse-canon ΔT polynomials.
// https://eclipse.gsfc.nasa.gov/SEcat5/deltatpoly.html
function deltaT(year) {
  if (year < 1941) {
    const t = year - 1920
    return 21.20 + t * (0.84493 + t * (-0.076100 + t * 0.0020936))
  }
  if (year < 1961) {
    const t = year - 1950
    return 29.07 + t * (0.40719 + t * (-1 / 233 + t / 2547))
  }
  if (year < 1986) {
    const t = year - 1975
    return 45.45 + t * (1.067 + t * (-1 / 260 - t / 718))
  }
  if (year < 2005) {
    const t = year - 2000
    return 63.86 + t * (0.3345 + t * (-0.060374 + t * (0.0017275 + t * (0.000651814 + t * 0.00002373599))))
  }
  const t = year - 2000
  return 62.92 + t * (0.32217 + t * 0.005589)
}

function solarPosition(utcMs) {
  const year = new Date(utcMs).getUTCFullYear()
  const yearStart = Date.UTC(year, 0, 1)
  const yearFraction = (utcMs - yearStart) / (Date.UTC(year + 1, 0, 1) - yearStart)
  const millennia = ((utcMs - J2000_NOON_MS) / DAY_MS + deltaT(year + yearFraction) / 86400) / 365250
  const centuries = millennia * 10

  const earthLongitude = EARTH_LONGITUDE.reduce((longitude, terms, power) => {
    const sum = terms.reduce((series, [amplitude, phase, rate]) => (
      series + amplitude * Math.cos(phase + rate * millennia)
    ), 0)
    return longitude + sum * millennia ** power
  }, 0) / RAD

  // Principal nutation terms. Aberration varies with the Earth–Sun distance.
  const sunMean = mod(280.4664567 + 360007.6982779 * millennia + 0.03032028 * millennia ** 2, 360)
  const moonMean = mod(218.3165 + 481267.8813 * centuries, 360)
  const node = mod(125.04452 - 1934.136261 * centuries + 0.0020708 * centuries ** 2, 360)
  const sunTwice = 2 * sunMean * RAD
  const moonTwice = 2 * moonMean * RAD
  const nodeAngle = node * RAD
  const nutation = (-17.20 * Math.sin(nodeAngle) - 1.32 * Math.sin(sunTwice)
    - 0.23 * Math.sin(moonTwice) + 0.21 * Math.sin(2 * nodeAngle)) / 3600
  const nutationObliquity = (9.20 * Math.cos(nodeAngle) + 0.57 * Math.cos(sunTwice)
    + 0.10 * Math.cos(moonTwice) - 0.09 * Math.cos(2 * nodeAngle)) / 3600
  const anomaly = mod(357.52911 + 35999.05029 * centuries, 360) * RAD
  const radiusAu = 1.00014 - 0.01671 * Math.cos(anomaly) - 0.00014 * Math.cos(2 * anomaly)
  const longitude = mod(earthLongitude + 180 + nutation - (0.09033 + 20.4898 / radiusAu) / 3600, 360)
  const obliquity = (23.43929111 - 0.013004167 * centuries + nutationObliquity) * RAD
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(longitude * RAD), Math.cos(longitude * RAD)) / RAD
  const equationOfTimeMinutes = 4 * signedAngle(sunMean - 0.0057183 - rightAscension + nutation * Math.cos(obliquity))
  return { longitude, equationOfTimeMinutes }
}

function solveSolarTerm(year, index) {
  const [name, longitude, approxDay] = SOLAR_TERMS[index]
  const guess = Date.UTC(year, Math.floor(index / 2), approxDay)
  let lower = guess - 4 * DAY_MS
  let upper = guess + 4 * DAY_MS
  // Longitude increases through every 15° crossing. Use the signed shortest
  // angle so the spring equinox crosses 0° the same way as any other term.
  while (upper - lower > 250) {
    const middle = (lower + upper) / 2
    if (signedAngle(solarPosition(middle).longitude - longitude) < 0) {
      lower = middle
    } else {
      upper = middle
    }
  }
  return { name, longitude, isJie: index % 2 === 0, utcMs: Math.round((lower + upper) / 2000) * 1000 }
}

function describeTerm({ name, longitude, isJie, utcMs }) {
  return { name, longitude, isJie, dateTimeUtc: new Date(utcMs).toISOString() }
}

function parseBirthDateTime(value) {
  const parts = typeof value === 'string'
    && /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))?$/.exec(value)
  if (!parts || parts[0] !== value) throw new TypeError('birthDateTime must use YYYY-MM-DD HH:mm[:ss[.SSS]] with an optional UTC offset')
  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', fraction = '', zone, sign, zoneHours = '0', zoneMinutes = '0'] = parts
  const [year, month, day, hour, minute, second] = [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number)
  if (year < FIRST_YEAR || year > LAST_YEAR) throw new RangeError('Supported birth years are 1940–2040')
  if (hour > 23 || minute > 59 || second > 59 || Number(zoneHours) > 23 || Number(zoneMinutes) > 59) {
    throw new RangeError('Invalid time or UTC offset')
  }
  const wallMs = Date.UTC(year, month - 1, day, hour, minute, second, Number(fraction.padEnd(3, '0')))
  const date = new Date(wallMs)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
    throw new RangeError('Invalid Gregorian birth date')
  }
  const offsetMagnitude = Number(zoneHours) * 60 + Number(zoneMinutes)
  const offsetMinutes = zone ? (sign === '-' ? 0 - offsetMagnitude : offsetMagnitude) : 480
  return { year, wallMs, offsetMinutes, utcMs: wallMs - offsetMinutes * MINUTE_MS }
}

function stemElement(stem) {
  return ELEMENTS[Math.floor(stem / 2)]
}

function tenGod(dayStem, otherStem) {
  const movement = mod(Math.floor(otherStem / 2) - Math.floor(dayStem / 2), 5)
  return TEN_GODS[movement][mod(otherStem - dayStem, 2)]
}

function describePillar(stem, branch, dayStem) {
  return {
    ganZhi: STEMS[stem] + BRANCHES[branch],
    stem: STEMS[stem],
    branch: BRANCHES[branch],
    stemElement: stemElement(stem),
    branchElement: BRANCH_ELEMENTS[branch],
    tenGod: tenGod(dayStem, stem),
    hiddenStems: Array.from(HIDDEN_STEMS[branch], character => {
      const index = STEMS.indexOf(character)
      return { stem: character, element: stemElement(index), tenGod: tenGod(dayStem, index) }
    }),
  }
}

function pillarFromCycle(index, dayStem) {
  return describePillar(mod(index, 10), mod(index, 12), dayStem)
}

function countElements(pillars) {
  const visible = Object.fromEntries(Array.from(ELEMENTS, element => [element, 0]))
  const hidden = { ...visible }
  for (const pillar of Object.values(pillars)) {
    visible[pillar.stemElement]++
    visible[pillar.branchElement]++
    for (const { element } of pillar.hiddenStems) hidden[element]++
  }
  return { visible, hidden }
}

function clockWarnings(clockMs, lateZiHour) {
  const clockMinute = mod(clockMs / MINUTE_MS, 1440)
  const warnings = []
  const minutesFromHour = mod(clockMinute, 120) - 60
  if (Math.abs(minutesFromHour) <= WARNING_MINUTES) {
    warnings.push({ code: 'NEAR_HOUR_BOUNDARY', minutesFromBoundary: minutesFromHour })
  }
  const rolloverMinute = lateZiHour === 'nextDay' ? 1380 : 0
  const minutesFromDay = mod(clockMinute - rolloverMinute + 720, 1440) - 720
  if (Math.abs(minutesFromDay) <= WARNING_MINUTES) {
    warnings.push({ code: 'NEAR_DAY_BOUNDARY', minutesFromBoundary: minutesFromDay })
  }
  return warnings
}

function calculateLuck(utcMs, previousJie, nextJie, chartYear, monthCycle, dayStem, forward) {
  const referenceJie = forward ? nextJie : previousJie
  const daysToJie = Math.abs(referenceJie.utcMs - utcMs) / DAY_MS
  const startAgeYears = daysToJie / 3
  const endAgeYears = startAgeYears + 100
  const step = forward ? 1 : -1
  return {
    direction: forward ? 'forward' : 'reverse',
    referenceJie: describeTerm(referenceJie),
    daysToJie,
    startAgeYears,
    decades: Array.from({ length: 10 }, (_, index) => ({
      startAgeYears: startAgeYears + index * 10,
      endAgeYears: startAgeYears + (index + 1) * 10,
      pillar: pillarFromCycle(monthCycle + step * (index + 1), dayStem),
    })),
    annual: Array.from({ length: Math.ceil(endAgeYears) + 1 }, (_, index) => {
      const year = chartYear + index
      return { year, pillar: pillarFromCycle(year - 1984, dayStem) }
    }),
  }
}

export function computeChart(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input must be an object')
  const { birthDateTime, gender, longitude, options = {} } = input
  if (gender !== 'female' && gender !== 'male') throw new TypeError('gender must be female or male')
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('options must be an object')
  if (longitude !== undefined && (!Number.isFinite(longitude) || Math.abs(longitude) > 180)) {
    throw new RangeError('longitude must be a number between -180 and 180')
  }
  const { lateZiHour = 'midnight', trueSolarTime = longitude !== undefined } = options
  if (lateZiHour !== 'midnight' && lateZiHour !== 'nextDay') {
    throw new TypeError('options.lateZiHour must be midnight or nextDay')
  }
  if (typeof trueSolarTime !== 'boolean' || (trueSolarTime && longitude === undefined)) {
    throw new TypeError('options.trueSolarTime must be boolean and requires longitude when enabled')
  }

  const { year, utcMs, wallMs, offsetMinutes } = parseBirthDateTime(birthDateTime)
  const solarOffsetMinutes = 4 * (longitude || 0)
  const longitudeMinutes = trueSolarTime ? solarOffsetMinutes - offsetMinutes : 0
  const equationOfTimeMinutes = trueSolarTime ? solarPosition(utcMs).equationOfTimeMinutes : 0
  const correctionMinutes = longitudeMinutes + equationOfTimeMinutes
  const clockMs = trueSolarTime ? utcMs + (solarOffsetMinutes + equationOfTimeMinutes) * MINUTE_MS : wallMs

  const terms = SOLAR_TERMS.map((_, index) => solveSolarTerm(year, index))
  const lichun = terms[2]
  const chartYear = utcMs < lichun.utcMs ? year - 1 : year
  const yearCycle = mod(chartYear - 1984, 60) // 1984, beginning at Li Chun, was 甲子.
  const surroundingTerms = [
    solveSolarTerm(year - 1, 22), solveSolarTerm(year - 1, 23),
    ...terms,
    solveSolarTerm(year + 1, 0), solveSolarTerm(year + 1, 1),
  ]
  const nextJieIndex = surroundingTerms.findIndex(term => term.isJie && term.utcMs > utcMs)
  const previousJie = surroundingTerms[nextJieIndex - 2]
  const nextJie = surroundingTerms[nextJieIndex]
  const monthFromTiger = mod((previousJie.longitude - 315) / 30, 12)
  // The 甲 year has 丙寅 as its first month. Advancing the year advances 12 months.
  const monthCycle = 2 + yearCycle * 12 + monthFromTiger

  const clockMinute = mod(clockMs / MINUTE_MS, 1440)
  const nextDay = lateZiHour === 'nextDay' && clockMinute >= 1380
  // Gregorian 2000-01-01 was 戊午 (index 54).
  const dayCycle = Math.floor((clockMs - DAY_CYCLE_ANCHOR_MS) / DAY_MS) + 54 + Number(nextDay)
  const dayStem = mod(dayCycle, 10)
  const hourBranch = Math.floor((clockMinute + 60) / 120) % 12
  const hourStem = mod(2 * dayStem + hourBranch, 10)
  const pillars = {
    year: pillarFromCycle(yearCycle, dayStem),
    month: pillarFromCycle(monthCycle, dayStem),
    day: pillarFromCycle(dayCycle, dayStem),
    hour: describePillar(hourStem, hourBranch, dayStem),
  }

  const warnings = clockWarnings(clockMs, lateZiHour)
  for (const term of surroundingTerms) {
    const minutesFromBoundary = (utcMs - term.utcMs) / MINUTE_MS
    if (Math.abs(minutesFromBoundary) <= WARNING_MINUTES) {
      warnings.push({ code: 'NEAR_SOLAR_TERM', term: describeTerm(term), minutesFromBoundary })
    }
  }
  const forward = (yearCycle % 2 === 0) === (gender === 'male')
  return {
    pillars,
    dayMaster: { stem: STEMS[dayStem], element: stemElement(dayStem), polarity: dayStem % 2 === 0 ? 'yang' : 'yin' },
    fiveElements: countElements(pillars),
    time: {
      birthDateTimeUtc: new Date(utcMs).toISOString(),
      utcOffsetMinutes: offsetMinutes,
      pillarDateTime: new Date(Math.floor(clockMs)).toISOString().slice(0, -1),
      trueSolarTime,
      longitudeMinutes,
      equationOfTimeMinutes,
      correctionMinutes,
      lateZiHour,
    },
    solarTerms: {
      year,
      supportedBirthYears: [FIRST_YEAR, LAST_YEAR],
      precisionMinutes: 1,
      warningMinutes: WARNING_MINUTES,
      terms: terms.map(describeTerm),
      previousJie: describeTerm(previousJie),
      nextJie: describeTerm(nextJie),
    },
    luck: calculateLuck(utcMs, previousJie, nextJie, chartYear, monthCycle, dayStem, forward),
    warnings,
  }
}
