export type ParamType = 'code' | 'mod' | 'layer' | 'number' | 'command' | 'behavior' | 'raw'
export interface Command { code: string; label: string; args?: string[] }
export interface Spec {
  name: string; title: string; hint?: string; group: '키' | '레이어' | '마우스' | '시스템' | '내 동작' | '노브'
  params: ParamType[]; paramNames?: string[]; commands?: Command[]; include?: string; custom?: boolean; sensor?: boolean
}
const c = (code: string, label: string, args?: string[]): Command => ({ code, label, args })
const I = (n: string) => `#include <dt-bindings/zmk/${n}.h>`

export const BUILTIN: Spec[] = [
  { name: '&kp', title: '키 입력', group: '키', params: ['code'] },
  { name: '&mt', title: '홀드: 조합키, 탭: 키', group: '키', params: ['mod', 'code'], paramNames: ['누르고 있을 때', '짧게 누를 때'] },
  { name: '&sk', title: '한 번만 조합키', hint: '다음 키 하나에만 적용', group: '키', params: ['mod'] },
  { name: '&kt', title: '키 토글', group: '키', params: ['code'] },
  { name: '&key_repeat', title: '직전 키 반복', group: '키', params: [] },
  { name: '&caps_word', title: 'Caps Word', hint: '한 단어만 대문자', group: '키', params: [] },
  { name: '&gresc', title: 'Esc / `', group: '키', params: [] },
  { name: '&trans', title: '아래 레이어 따름', group: '키', params: [] },
  { name: '&none', title: '없음', group: '키', params: [] },
  { name: '&mo', title: '누르는 동안 레이어', group: '레이어', params: ['layer'] },
  { name: '&lt', title: '홀드: 레이어, 탭: 키', group: '레이어', params: ['layer', 'code'], paramNames: ['누르고 있을 때', '짧게 누를 때'] },
  { name: '&to', title: '레이어로 이동', group: '레이어', params: ['layer'] },
  { name: '&tog', title: '레이어 켜고 끄기', group: '레이어', params: ['layer'] },
  { name: '&sl', title: '한 번만 레이어', group: '레이어', params: ['layer'] },
  { name: '&mkp', title: '마우스 버튼', group: '마우스', params: ['command'], include: I('pointing'), commands: [c('LCLK', '왼쪽 클릭'), c('RCLK', '오른쪽 클릭'), c('MCLK', '가운데 클릭'), c('MB4', '뒤로'), c('MB5', '앞으로')] },
  { name: '&mmv', title: '마우스 이동', group: '마우스', params: ['command'], include: I('pointing'), commands: [c('MOVE_UP', '위'), c('MOVE_DOWN', '아래'), c('MOVE_LEFT', '왼쪽'), c('MOVE_RIGHT', '오른쪽')] },
  { name: '&msc', title: '스크롤', group: '마우스', params: ['command'], include: I('pointing'), commands: [c('SCRL_UP', '위'), c('SCRL_DOWN', '아래'), c('SCRL_LEFT', '왼쪽'), c('SCRL_RIGHT', '오른쪽')] },
  { name: '&bt', title: '블루투스', group: '시스템', params: ['command'], include: I('bt'), commands: [c('BT_SEL', '기기 선택', ['기기 번호 (0부터)']), c('BT_NXT', '다음 기기'), c('BT_PRV', '이전 기기'), c('BT_CLR', '현재 기기 연결 지우기'), c('BT_CLR_ALL', '모든 연결 지우기'), c('BT_DISC', '연결 끊기', ['기기 번호 (0부터)'])] },
  { name: '&out', title: '출력 전환', group: '시스템', params: ['command'], include: I('outputs'), commands: [c('OUT_USB', 'USB'), c('OUT_BLE', '블루투스'), c('OUT_TOG', '번갈아 전환')] },
  { name: '&rgb_ug', title: 'RGB 조명', group: '시스템', params: ['command'], include: I('rgb'), commands: [c('RGB_TOG', '켜고 끄기'), c('RGB_ON', '켜기'), c('RGB_OFF', '끄기'), c('RGB_BRI', '밝게'), c('RGB_BRD', '어둡게'), c('RGB_HUI', '색상 +'), c('RGB_HUD', '색상 -'), c('RGB_SAI', '채도 +'), c('RGB_SAD', '채도 -'), c('RGB_SPI', '빠르게'), c('RGB_SPD', '느리게'), c('RGB_EFF', '다음 효과'), c('RGB_EFR', '이전 효과')] },
  { name: '&bl', title: '백라이트', group: '시스템', params: ['command'], include: I('backlight'), commands: [c('BL_TOG', '켜고 끄기'), c('BL_ON', '켜기'), c('BL_OFF', '끄기'), c('BL_INC', '밝게'), c('BL_DEC', '어둡게'), c('BL_CYCLE', '밝기 순환'), c('BL_SET', '밝기 지정', ['밝기 (0~100)'])] },
  { name: '&ext_power', title: '외부 전원', group: '시스템', params: ['command'], include: I('ext_power'), commands: [c('EP_TOG', '켜고 끄기'), c('EP_ON', '켜기'), c('EP_OFF', '끄기')] },
  { name: '&soft_off', title: '전원 끄기', group: '시스템', params: [] },
  { name: '&sys_reset', title: '재시작', group: '시스템', params: [] },
  { name: '&bootloader', title: '펌웨어 설치 모드', group: '시스템', params: [] },
  { name: '&studio_unlock', title: 'ZMK Studio 잠금 해제', group: '시스템', params: [] },
  { name: '&inc_dec_kp', title: '돌리면 키 입력', group: '노브', sensor: true, params: ['code', 'code'], paramNames: ['시계 방향', '반시계 방향'] },
]

export const MACRO_CONTROLS: Spec[] = [
  { name: '&macro_tap', title: '이후: 눌렀다 떼기', group: '내 동작', params: [] },
  { name: '&macro_press', title: '이후: 누르기만', group: '내 동작', params: [] },
  { name: '&macro_release', title: '이후: 떼기만', group: '내 동작', params: [] },
  { name: '&macro_pause_for_release', title: '키를 뗄 때까지 대기', group: '내 동작', params: [] },
  { name: '&macro_wait_time', title: '키 사이 간격(ms)', group: '내 동작', params: ['number'] },
  { name: '&macro_tap_time', title: '누르는 시간(ms)', group: '내 동작', params: ['number'] },
]
