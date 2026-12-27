// Tingulli i shkurtër i ritmit (V228b), me Web Audio: pa skedar zanor dhe pa plugin. Konteksti hapet në prekjen e
// parë që e ndez; pa Web Audio nuk bën asgjë.

let context: AudioContext | null = null

export function beep(high = false) {
  if (typeof AudioContext !== 'function') return
  context ??= new AudioContext()
  void context.resume()
  const at = context.currentTime
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.frequency.value = high ? 990 : 660
  volume.gain.setValueAtTime(0.2, at)
  volume.gain.exponentialRampToValueAtTime(0.001, at + 0.12)
  tone.connect(volume).connect(context.destination)
  tone.start(at)
  tone.stop(at + 0.12)
}
