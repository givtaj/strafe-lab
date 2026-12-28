// Short synthesized effects. No audio files, streaming or microphone.
export function effects() {
  let audio, muted = false
  function enable() {
    if (muted || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') audio.resume().catch(() => {})
    } catch { /* The game is also playable without audio. */ }
  }
  function play(name) {
    if (muted || audio?.state !== 'running') return
    const [high,low,time,volume,wave] = {
      fire:[470,64,.123,.064,'sawtooth'], remote:[205,50,.09,.019,'triangle'],
      hit:[1550,650,.07,.07], frag:[630,1660,.18,.067],
      hurt:[140,45,.13,.057,'triangle'], count:[485,396,.10,.043], go:[710,1100,.22,.06],
      jump:[145,380,.1,.041,'triangle'], pad:[235,1040,.3,.045,'triangle'],
    }[name]
    const start = audio.currentTime
    const osc = audio.createOscillator(), gain = audio.createGain()
    osc.type = wave || 'sine'
    osc.frequency.setValueAtTime(high,start)
    osc.frequency.exponentialRampToValueAtTime(low,start+time)
    gain.gain.setValueAtTime(.0001,start)
    gain.gain.linearRampToValueAtTime(volume,start+.003)
    gain.gain.exponentialRampToValueAtTime(.0001,start+time)
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(start+time)
  }
  return { enable, play, toggle() {
    muted = !muted
    if (!muted) enable()
    return muted
  } }
}
