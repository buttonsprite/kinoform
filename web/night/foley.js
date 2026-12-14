// Non-musical foley. Seeded noise keeps playback and export identical without any recordings.
const rate = 48000
export function foley() {
  let state = 91832
  function noise() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2147483648 - 1
  }
  function make(seconds, fill) {
    const audio = new AudioBuffer({
      sampleRate: rate,
      length: Math.round(rate * seconds),
      numberOfChannels: 1,
    })
    const data = audio.getChannelData(0)
    fill(data)
    for (let i = 0; i < data.length; i++)
      data[i] *= Math.min(1, i / 160, (data.length - 1 - i) / 280)
    return audio
  }
  function contact(data, t, level, decay, lowpass) {
    const start = Math.round(t * rate)
    let low = 0
    for (let i = start; i < data.length && i < start + rate * decay * 7; i++) {
      low += (noise() - low) * lowpass
      const u = (i - start) / rate
      data[i] += level * low * Math.min(1, u * 1700) * Math.exp(-u / decay)
    }
  }
  const rain = make(6, (data) => {
    let low = 0
    for (let i = 0; i < data.length; i++) {
      low += 0.14 * (noise() - low)
      data[i] = low * 0.046 + noise() * 0.007
    }
    for (let i = 0; i < 205; i++) contact(data, (noise() + 1) * 3, 0.036, 0.008, 0.65)
  })
  const rail = make(2.32, (data) => {
    let low = 0,
      wind = 0
    for (let i = 0; i < data.length; i++) {
      low += 0.022 * (noise() - low)
      wind += 0.11 * (low - wind)
      const t = i / data.length
      data[i] = (wind * 0.74 + (low - wind) * 0.42 + noise() * 0.012) * Math.sin(Math.PI * t) ** 1.6
    }
    for (let i = 0; i < 5; i++) {
      const t = 0.16 + i * 0.321
      contact(data, t, 0.29, 0.043, 0.096)
      contact(data, t + 0.066, 0.17, 0.039, 0.125)
    }
  })
  return {
    rain,
    rail,
    button: make(0.19, (d) => {
      contact(d, 0.04, 0.64, 0.012, 0.39)
      contact(d, 0.077, 0.32, 0.021, 0.18)
    }),
    type: make(0.49, (d) => {
      for (let t of [0.013, 0.079, 0.151, 0.29, 0.37]) contact(d, t, 0.5, 0.018, 0.32)
    }),
    click: make(0.17, (d) => {
      contact(d, 0.033, 0.39, 0.009, 0.83)
      contact(d, 0.054, 0.52, 0.019, 0.23)
    }),
    pop: make(0.26, (d) => {
      contact(d, 0.06, 1.47, 0.032, 0.071)
      contact(d, 0.08, 0.32, 0.019, 0.26)
    }),
  }
}
