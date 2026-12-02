// cm-chessboard rasmlarni (sprite) XMLHttpRequest bilan yuklaydi.
// Android ilovada CapacitorHttp XHR'ni native HTTP'ga o'tkazadi va lokal
// fayllar yuklanmay qoladi — shaxmat donalari ko'rinmaydi. Shuning uchun
// sprite'larni build ichiga joylab, sahifaga oldindan qo'yib qo'yamiz.
import pieces from 'cm-chessboard/assets/pieces/standard.svg?raw'
import markers from 'cm-chessboard/assets/extensions/markers/markers.svg?raw'
import arrows from 'cm-chessboard/assets/extensions/arrows/arrows.svg?raw'

const SPRITES = {
  'cm-chessboard-sprite': pieces,
  'cm-chessboard-markers': markers,
  'cm-chessboard-arrows': arrows,
}

export function injectBoardSprites() {
  for (const [id, svg] of Object.entries(SPRITES)) {
    if (document.getElementById(id)) continue
    const wrapper = document.createElement('div')
    wrapper.id = id
    wrapper.setAttribute('aria-hidden', 'true')
    wrapper.style.transform = 'scale(0)'
    wrapper.style.position = 'absolute'
    wrapper.innerHTML = svg
    document.body.appendChild(wrapper)
  }
}
