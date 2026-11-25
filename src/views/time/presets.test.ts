import { describe, expect, it } from 'vitest'
import { computeStats } from '../../core/dataset'
import type { Channel, Dataset } from '../../core/types'
import { TIME_PRESETS, presetPanels, resolvePreset, resolvePresets, type TimePreset } from './presets'

function channel(id: string, short: string, unit: string): Channel {
  const values = Float64Array.from([1, 2, 3])
  return {
    id,
    token: id.replace(/#\d+$/, ''),
    occurrence: 1,
    column: 0,
    meta: { label: short, short, unit, quantity: 'other', group: 'other', known: false },
    values,
    stats: computeStats(values),
  }
}

function dataset(channels: Channel[]): Dataset {
  return {
    id: 'ds1',
    name: 'Data.txt',
    sizeBytes: 1,
    format: 'xplane',
    rowCount: 3,
    channels,
    timeSourceId: null,
    elapsed: Float64Array.from([0, 1, 2]),
    segments: [{ start: 0, end: 3, reason: 'start' }],
    sampleRateHz: 1,
    warnings: [],
    signature: 'sig',
    loadedAt: 0,
  }
}

const lookupOf = (channels: Channel[]) => {
  const map = new Map(channels.map((c) => [c.id, c]))
  return (id: string) => map.get(id)
}

describe('resolvePreset', () => {
  const preset: TimePreset = {
    id: 'test',
    name: 'Test',
    description: '',
    panels: [
      ['a', 'b', 'missing'],
      [['alt-missing', 'c']],
      ['a', 'd'],
      ['nothing'],
    ],
  }

  it('keeps existing channels, takes the first existing alternative and never repeats a channel', () => {
    const channels = [channel('a', 'A', 'kt'), channel('b', 'B', 'kt'), channel('c', 'C', 'ft'), channel('d', 'D', 'kt')]
    expect(resolvePreset(preset, lookupOf(channels))).toEqual([['a', 'b'], ['c'], ['d']])
  })

  it('splits a panel whose channels have different units (no dual axes)', () => {
    const channels = [channel('a', 'A', 'kt'), channel('b', 'B', 'deg'), channel('d', 'D', 'deg')]
    expect(resolvePreset(preset, lookupOf(channels))).toEqual([['a'], ['b'], ['d']])
  })

  it('caps series per panel and the number of panels', () => {
    const many: TimePreset = { id: 'many', name: 'Many', description: '', panels: [['a', 'b', 'c', 'd'], ['e'], ['f']] }
    const channels = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => channel(id, id, 'kt'))
    expect(resolvePreset(many, lookupOf(channels), 2, 3)).toEqual([['a', 'b', 'c'], ['d']])
  })

  it('gives nothing for a log without the preset channels', () => {
    expect(resolvePreset(preset, () => undefined)).toEqual([])
  })
})

describe('the built-in presets', () => {
  it('cover the six kinds of test, each with a name and a description', () => {
    expect(TIME_PRESETS.map((p) => p.name)).toEqual([
      'Longitudinal',
      'Lateral-directional',
      'Performance',
      'Engines',
      'Controls & trim',
      'Propulsion control',
    ])
    for (const preset of TIME_PRESETS) expect(preset.description.length).toBeGreaterThan(10)
  })

  it('look channels up by X-Plane token and summarise them by short name', () => {
    const ds = dataset([
      channel('_Vind,_kias', 'KIAS', 'kt'),
      channel('Vtrue,_ktas', 'KTAS', 'kt'),
      channel('p-alt,ftMSL', 'Altitude', 'ft'),
      channel('pitch,__deg', 'Pitch', 'deg'),
      channel('alpha,__deg', 'AoA', 'deg'),
      channel('thro1,handl', 'Throttle 1', ''),
      channel('thro2,handl', 'Throttle 2', ''),
      channel('thrst,_1,lb', 'Thrust 1', 'lb'),
    ])
    const resolved = resolvePresets(ds)
    const longitudinal = resolved.find((r) => r.preset.id === 'longitudinal')
    expect(longitudinal?.panels).toEqual([['_Vind,_kias', 'Vtrue,_ktas'], ['p-alt,ftMSL'], ['pitch,__deg', 'alpha,__deg']])
    expect(longitudinal?.summary).toBe('KIAS, KTAS · Altitude · Pitch, AoA')
    const propulsion = resolved.find((r) => r.preset.id === 'propulsion')
    expect(propulsion?.panels).toEqual([['thro1,handl', 'thro2,handl'], ['thrst,_1,lb'], ['pitch,__deg']])
    const lateral = resolved.find((r) => r.preset.id === 'lateral')
    expect(lateral?.panels).toEqual([])
    expect(lateral?.summary).toBe('')
  })

  it('makes panel configs with fresh ids and the colours in order', () => {
    let n = 0
    const panels = presetPanels([['a', 'b'], ['c']], () => `p${(n += 1)}`)
    expect(panels).toEqual([
      { id: 'p1', channelIds: ['a', 'b'], slots: [0, 1] },
      { id: 'p2', channelIds: ['c'], slots: [0] },
    ])
  })
})

/** A synthetic twin-engine log with every channel the presets name (each alternative too), in its X-Plane unit. */
const EVERY_CHANNEL: Channel[] = [
  channel('_Vind,_kias', 'KIAS', 'kt'),
  channel('_Vind,_keas', 'KEAS', 'kt'),
  channel('Vtrue,_ktas', 'KTAS', 'kt'),
  channel('p-alt,ftMSL', 'PA', 'ft'),
  channel('___CG,ftMSL', 'h', 'ft'),
  channel('__VVI,__fpm', 'VVI', 'fpm'),
  channel('pitch,__deg', 'θ', 'deg'),
  channel('_roll,__deg', 'φ', 'deg'),
  channel('alpha,__deg', 'α', 'deg'),
  channel('_beta,__deg', 'β', 'deg'),
  channel('Gload,norml', 'n_z', 'g'),
  channel('____P,deg/s', 'P', 'deg/s'),
  channel('____Q,deg/s', 'Q', 'deg/s'),
  channel('____R,deg/s', 'R', 'deg/s'),
  channel('elev1,__deg', 'δe L', 'deg'),
  channel('elev1,__deg#2', 'δe R', 'deg'),
  channel('Lailn,1,deg', 'δa L', 'deg'),
  channel('rudr1,__deg', 'δr', 'deg'),
  channel('_elev,_surf', 'δe ratio', ''),
  channel('ailrn,_surf', 'δa ratio', ''),
  channel('ruddr,_surf', 'δr ratio', ''),
  channel('_elev,stick', 'Pitch in', ''),
  channel('ailrn,stick', 'Roll in', ''),
  channel('ruddr,stick', 'Pedal in', ''),
  channel('_trim,_elev', 'Pitch trim', ''),
  channel('_trim,ailrn', 'Roll trim', ''),
  channel('_trim,ruddr', 'Yaw trim', ''),
  channel('_flap,postn', 'Flaps', ''),
  channel('_flap,handl', 'Flap lever', ''),
  channel('sbrak,postn', 'Speedbrake', ''),
  channel('sbrak,handl', 'Speedbrake lever', ''),
  channel('hding,_true', 'ψ true', 'deg'),
  channel('hding,__mag', 'ψ mag', 'deg'),
  ...[1, 2].flatMap((i) => [
    channel(`thro${i},handl`, `Throttle ${i}`, ''),
    channel(`thrst,_${i},lb`, `Thrust ${i}`, 'lb'),
    channel(`N1__${i},_pcnt`, `N1 ${i}`, '%'),
    channel(`N2__${i},_pcnt`, `N2 ${i}`, '%'),
    channel(`FF__${i},_lb/h`, `FF ${i}`, 'lb/h'),
    channel(`EPR_${i},_part`, `EPR ${i}`, ''),
    channel(`engn${i},__rpm`, `Engine speed ${i}`, 'rpm'),
  ]),
]

const without = (...ids: string[]) => dataset(EVERY_CHANNEL.filter((c) => !ids.includes(c.id)))

/** Every mode preset resolved for a dataset, by id */
const modesOf = (ds: Dataset) =>
  Object.fromEntries(resolvePresets(ds).flatMap((r) => r.modes.map((mode) => [mode.preset.id, mode] as const)))

describe('the six presets', () => {
  const engines = (token: (engine: number) => string, n = 8) => Array.from({ length: n }, (_, i) => token(i + 1))

  it('keep their panels', () => {
    expect(TIME_PRESETS.map((p) => [p.id, p.panels])).toEqual([
      [
        'longitudinal',
        [
          ['_Vind,_kias', 'Vtrue,_ktas'],
          [['p-alt,ftMSL', '___CG,ftMSL']],
          ['pitch,__deg', 'alpha,__deg'],
          ['____Q,deg/s'],
          [['elev1,__deg', '_elev,_surf', '_elev,stick']],
        ],
      ],
      [
        'lateral',
        [
          ['_roll,__deg'],
          ['_beta,__deg'],
          ['____P,deg/s', '____R,deg/s'],
          [
            ['ailrn,_surf', 'ailrn,stick'],
            ['ruddr,_surf', 'ruddr,stick'],
          ],
        ],
      ],
      [
        'performance',
        [
          ['_Vind,_kias'],
          [['p-alt,ftMSL', '___CG,ftMSL']],
          ['__VVI,__fpm'],
          engines((i) => `N1__${i},_pcnt`, 4),
          engines((i) => `thro${i},handl`, 4),
          engines((i) => `FF__${i},_lb/h`, 4),
        ],
      ],
      [
        'engines',
        [
          engines((i) => `N1__${i},_pcnt`),
          engines((i) => `N2__${i},_pcnt`),
          engines((i) => `FF__${i},_lb/h`),
          engines((i) => `thrst,_${i},lb`),
          engines((i) => `EPR_${i},_part`),
          engines((i) => `engn${i},__rpm`),
        ],
      ],
      [
        'controls',
        [
          ['_elev,stick', 'ailrn,stick', 'ruddr,stick'],
          ['_elev,_surf', 'ailrn,_surf', 'ruddr,_surf'],
          ['_trim,_elev', '_trim,ailrn', '_trim,ruddr'],
          [
            ['_flap,postn', '_flap,handl'],
            ['sbrak,postn', 'sbrak,handl'],
          ],
          engines((i) => `thro${i},handl`, 4),
        ],
      ],
      [
        'propulsion',
        [
          engines((i) => `thro${i},handl`, 4),
          engines((i) => `thrst,_${i},lb`, 4),
          ['pitch,__deg'],
          ['__VVI,__fpm'],
          [['hding,_true', 'hding,__mag']],
          ['_roll,__deg'],
        ],
      ],
    ])
  })

  it('resolve to the same panels on a log with every channel', () => {
    const resolved = resolvePresets(dataset(EVERY_CHANNEL))
    expect(Object.fromEntries(resolved.map((r) => [r.preset.id, r.panels]))).toEqual({
      longitudinal: [['_Vind,_kias', 'Vtrue,_ktas'], ['p-alt,ftMSL'], ['pitch,__deg', 'alpha,__deg'], ['____Q,deg/s'], ['elev1,__deg']],
      lateral: [['_roll,__deg'], ['_beta,__deg'], ['____P,deg/s', '____R,deg/s'], ['ailrn,_surf', 'ruddr,_surf']],
      performance: [
        ['_Vind,_kias'],
        ['p-alt,ftMSL'],
        ['__VVI,__fpm'],
        ['N1__1,_pcnt', 'N1__2,_pcnt'],
        ['thro1,handl', 'thro2,handl'],
        ['FF__1,_lb/h', 'FF__2,_lb/h'],
      ],
      engines: [
        ['N1__1,_pcnt', 'N1__2,_pcnt'],
        ['N2__1,_pcnt', 'N2__2,_pcnt'],
        ['FF__1,_lb/h', 'FF__2,_lb/h'],
        ['thrst,_1,lb', 'thrst,_2,lb'],
        ['EPR_1,_part', 'EPR_2,_part'],
        ['engn1,__rpm', 'engn2,__rpm'],
      ],
      controls: [
        ['_elev,stick', 'ailrn,stick', 'ruddr,stick'],
        ['_elev,_surf', 'ailrn,_surf', 'ruddr,_surf'],
        ['_trim,_elev', '_trim,ailrn', '_trim,ruddr'],
        ['_flap,postn', 'sbrak,postn'],
        ['thro1,handl', 'thro2,handl'],
      ],
      propulsion: [
        ['thro1,handl', 'thro2,handl'],
        ['thrst,_1,lb', 'thrst,_2,lb'],
        ['pitch,__deg'],
        ['__VVI,__fpm'],
        ['hding,_true'],
        ['_roll,__deg'],
      ],
    })
  })
})

describe('the mode presets', () => {
  it('sit under Longitudinal and Lateral-directional, named as the Dynamic modes tab names them', () => {
    expect(resolvePresets(dataset(EVERY_CHANNEL)).map((r) => [r.preset.id, r.modes.map((m) => m.preset.name)])).toEqual([
      ['longitudinal', ['Short period', 'Phugoid']],
      ['lateral', ['Roll subsidence', 'Spiral', 'Dutch roll']],
      ['performance', []],
      ['engines', []],
      ['controls', []],
      ['propulsion', []],
    ])
    for (const mode of TIME_PRESETS.flatMap((p) => p.modes ?? [])) {
      expect(mode.description).toMatch(new RegExp(`^${mode.name}, as in Cook Fig\\. [67]\\.1[0-3]: `))
    }
    const shortPeriod = TIME_PRESETS[0].modes?.[0]
    expect(shortPeriod?.description).toMatch(/normal load factor in g where Cook plots the normal acceleration in m\/s²$/)
  })

  it('give each quantity of Cook’s flight recording its own panel, in his order', () => {
    const modes = modesOf(dataset(EVERY_CHANNEL))
    expect(Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.panels]))).toEqual({
      'short-period': [['____Q,deg/s'], ['alpha,__deg'], ['Gload,norml'], ['elev1,__deg']],
      phugoid: [['_Vind,_keas'], ['pitch,__deg'], ['p-alt,ftMSL'], ['elev1,__deg']],
      'roll-subsidence': [['____P,deg/s'], ['_roll,__deg'], ['Lailn,1,deg']],
      spiral: [['_roll,__deg'], ['_beta,__deg'], ['_Vind,_keas'], ['p-alt,ftMSL']],
      'dutch-roll': [['____R,deg/s'], ['____P,deg/s'], ['_beta,__deg'], ['rudr1,__deg']],
    })
    expect(modes['short-period'].summary).toBe('Q · α · n_z · δe L')
  })

  it('put one channel in each panel', () => {
    for (const mode of TIME_PRESETS.flatMap((p) => p.modes ?? [])) {
      for (const spec of mode.panels) expect(spec).toHaveLength(1)
    }
    for (const mode of Object.values(modesOf(dataset(EVERY_CHANNEL)))) {
      for (const ids of mode.panels) expect(ids).toHaveLength(1)
    }
  })

  it.each([
    // mode, panel, channels the log lacks, channel plotted
    ['short-period', 3, [], 'elev1,__deg'],
    ['short-period', 3, ['elev1,__deg', 'elev1,__deg#2'], '_elev,_surf'],
    ['short-period', 3, ['elev1,__deg', 'elev1,__deg#2', '_elev,_surf'], '_elev,stick'],
    ['phugoid', 3, ['elev1,__deg', 'elev1,__deg#2'], '_elev,_surf'],
    ['phugoid', 3, ['elev1,__deg', 'elev1,__deg#2', '_elev,_surf'], '_elev,stick'],
    ['phugoid', 0, ['_Vind,_keas'], '_Vind,_kias'],
    ['phugoid', 2, ['p-alt,ftMSL'], '___CG,ftMSL'],
    ['roll-subsidence', 2, ['Lailn,1,deg'], 'ailrn,_surf'],
    ['roll-subsidence', 2, ['Lailn,1,deg', 'ailrn,_surf'], 'ailrn,stick'],
    ['spiral', 2, ['_Vind,_keas'], '_Vind,_kias'],
    ['spiral', 3, ['p-alt,ftMSL'], '___CG,ftMSL'],
    ['dutch-roll', 3, ['rudr1,__deg'], 'ruddr,_surf'],
    ['dutch-roll', 3, ['rudr1,__deg', 'ruddr,_surf'], 'ruddr,stick'],
  ] as const)('%s, panel %i, without %j: %s', (id, panel, missing, expected) => {
    expect(modesOf(without(...missing))[id].panels[panel]).toEqual([expected])
  })

  it('leave out a quantity the log has no channel for', () => {
    const modes = modesOf(without('elev1,__deg', 'elev1,__deg#2', '_elev,_surf', '_elev,stick', '_Vind,_keas', '_Vind,_kias'))
    expect(modes['short-period'].panels).toEqual([['____Q,deg/s'], ['alpha,__deg'], ['Gload,norml']])
    expect(modes.phugoid.panels).toEqual([['pitch,__deg'], ['p-alt,ftMSL']])
  })

  it.each(['short-period', 'phugoid', 'roll-subsidence', 'spiral', 'dutch-roll'])(
    '%s: none in log without its channels',
    (id) => {
      const mode = TIME_PRESETS.flatMap((p) => p.modes ?? []).find((m) => m.id === id)
      const named = (mode?.panels ?? []).flat(2)
      expect(named.length).toBeGreaterThan(0)
      const resolved = modesOf(without(...named))[id]
      expect(resolved.panels).toEqual([])
      expect(resolved.summary).toBe('')
    },
  )
})
