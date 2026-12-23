import data from './keycodes.json'

export interface Keycode { code: string; names: string[]; desc: string; tab: string }

const PREFERRED: Record<string, string> = { RETURN: 'ENTER', NUMBER_1: 'N1', NUMBER_2: 'N2', NUMBER_3: 'N3', NUMBER_4: 'N4', NUMBER_5: 'N5', NUMBER_6: 'N6', NUMBER_7: 'N7', NUMBER_8: 'N8', NUMBER_9: 'N9', NUMBER_0: 'N0' }

function tabOf(n: string, ctx: string): string {
  if (/^[A-Z]$/.test(n)) return '글자'
  if (/^NUMBER_|^F\d+$/.test(n)) return n[0] === 'F' ? 'F키' : '숫자·기호'
  if (/^(LEFT|RIGHT)_(CONTROL|SHIFT|ALT|GUI)$/.test(n)) return '편집·이동'
  if (/^LANG|^INTERNATIONAL/.test(n)) return '언어'
  if (ctx === 'Keypad' || n.startsWith('KP_')) return '숫자패드'
  if (/^(C_(VOL|MUTE|PLAY|PAUSE|NEXT|PREV|STOP|EJECT|FAST|REW|REC|RANDOM|REPEAT|BRI))/.test(n)) return '미디어'
  if (/^(RETURN|ESCAPE|BACKSPACE|TAB|SPACE|CAPSLOCK|INSERT|HOME|PAGE_UP|DELETE|END|PAGE_DOWN|(RIGHT|LEFT|DOWN|UP)_ARROW|PRINTSCREEN|SCROLLLOCK|PAUSE_BREAK|K_APPLICATION)$/.test(n)) return '편집·이동'
  if (/^(EXCL|AT_|HASH|DOLLAR|PERCENT|CARET|AMPERS|ASTER|LEFT_|RIGHT_|MINUS|UNDER|EQUAL|PLUS|BACKSLASH|PIPE$|SEMI|COLON|SINGLE|DOUBLE|GRAVE|TILDE$|COMMA|LESS|PERIOD|GREATER|SLASH|QUESTION)/.test(n)) return '숫자·기호'
  return '기타'
}

export const KEYCODES: Keycode[] = (data as { n: string[]; d: string; c: string }[]).map(k => {
  const names = k.n.filter(n => !n.includes('('))
  return { code: PREFERRED[names[0]] ?? names[0], names, desc: k.d, tab: tabOf(names[0], k.c) }
}).concat([{ code: 'GLOBE', names: ['GLOBE', 'C_AC_NEXT_KEYBOARD_LAYOUT_SELECT'], desc: 'Globe (macOS fn)', tab: '언어' }])

export const TABS = ['글자', '숫자·기호', '편집·이동', 'F키', '미디어', '언어', '숫자패드', '기타']
const byName = new Map(KEYCODES.flatMap(k => k.names.map(n => [n, k] as const)))
export const findCode = (n: string) => byName.get(n)

const SYMBOL: Record<string, string> = {
  EXCLAMATION: '!', AT_SIGN: '@', HASH: '#', DOLLAR: '$', PERCENT: '%', CARET: '^', AMPERSAND: '&', ASTERISK: '*', LEFT_PARENTHESIS: '(', RIGHT_PARENTHESIS: ')',
  MINUS: '-', UNDERSCORE: '_', EQUAL: '=', PLUS: '+', LEFT_BRACKET: '[', RIGHT_BRACKET: ']', LEFT_BRACE: '{', RIGHT_BRACE: '}', BACKSLASH: '\\', PIPE: '|',
  SEMICOLON: ';', COLON: ':', SINGLE_QUOTE: "'", DOUBLE_QUOTES: '"', GRAVE: '`', TILDE: '~', COMMA: ',', LESS_THAN: '<', PERIOD: '.', GREATER_THAN: '>', SLASH: '/', QUESTION: '?',
  RETURN: '↵', ESCAPE: 'Esc', BACKSPACE: '⌫', TAB: 'Tab', SPACE: 'Space', CAPSLOCK: 'Caps', DELETE: 'Del', INSERT: 'Ins', HOME: 'Home', END: 'End', PAGE_UP: 'PgUp', PAGE_DOWN: 'PgDn',
  RIGHT_ARROW: '→', LEFT_ARROW: '←', UP_ARROW: '↑', DOWN_ARROW: '↓', PRINTSCREEN: 'PrtSc', SCROLLLOCK: 'ScrLk', PAUSE_BREAK: 'Pause', K_APPLICATION: 'Menu',
  LEFT_CONTROL: '⌃', LEFT_SHIFT: '⇧', LEFT_ALT: '⌥', LEFT_GUI: '⌘', RIGHT_CONTROL: '⌃R', RIGHT_SHIFT: '⇧R', RIGHT_ALT: '⌥R', RIGHT_GUI: '⌘R',
  C_VOLUME_UP: 'Vol +', C_VOLUME_DOWN: 'Vol -', C_MUTE: 'Mute', C_PLAY_PAUSE: 'Play', C_NEXT: 'Next', C_PREVIOUS: 'Prev', C_BRIGHTNESS_INC: 'Bri +', C_BRIGHTNESS_DEC: 'Bri -',
  LANGUAGE_1: '한/영', LANGUAGE_2: '한자', GLOBE: 'fn',
}
export const MODS: [string, string, string][] = [['LC', '⌃', 'LCTRL'], ['LS', '⇧', 'LSHIFT'], ['LA', '⌥', 'LALT'], ['LG', '⌘', 'LGUI'], ['RC', '⌃R', 'RCTRL'], ['RS', '⇧R', 'RSHIFT'], ['RA', '⌥R', 'RALT'], ['RG', '⌘R', 'RGUI']]

export function splitMods(code: string): { mods: string[]; base: string } {
  const mods: string[] = []
  let m
  while ((m = /^(LC|LS|LA|LG|RC|RS|RA|RG)\((.*)\)$/s.exec(code))) { mods.push(m[1]); code = m[2].trim() }
  return { mods, base: code }
}
export const joinMods = (mods: string[], base: string) => [...mods].reverse().reduce((s, m) => `${m}(${s})`, base)

export function codeLabel(code: string): string {
  const { mods, base } = splitMods(code)
  const k = findCode(base)
  const name = k ? SYMBOL[k.names[0]] ?? (/^NUMBER_/.test(k.names[0]) ? k.names[0].slice(-1) : k.names.reduce((a, b) => (b.length < a.length ? b : a)).replace(/^[CK]_/, '')) : base
  return mods.map(m => MODS.find(x => x[0] === m)![1]).join('') + name
}
