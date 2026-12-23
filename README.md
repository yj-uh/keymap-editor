# 키맵 편집기

ZMK 키보드의 키맵을 브라우저에서 고치고, GitHub에 저장해 펌웨어까지 빌드하는 편집기입니다. [nickcoutsos/keymap-editor](https://github.com/nickcoutsos/keymap-editor)를 참고해 새로 만들었습니다.

열기: https://yj-uh.github.io/keymap-editor/

## 쓰는 법

1. 키를 누르고 아래에서 바꿀 동작을 고릅니다. 바꾼 키에는 노란 점이 표시됩니다.
2. **저장하고 빌드**를 눌러 변경점을 확인하고 저장합니다.
3. 빌드가 끝나면 **펌웨어 받기**로 zip을 내려받아 `.uf2`를 키보드에 넣습니다.

보기만 할 때는 토큰이 필요 없습니다. 저장하려면 키맵 repo 하나에만 권한을 준 fine-grained 토큰이 필요합니다(Contents: Read and write, Actions: Read-only). 토큰은 브라우저에만 저장되고 GitHub에만 전송됩니다.

## 개발

```sh
npm install
npm run dev
npm test
npm run build
```

`main`에 push하면 GitHub Actions가 테스트하고 GitHub Pages에 배포합니다.

키맵은 모델에서 다시 생성하지 않고 원문의 해당 위치만 고칩니다. 그래서 편집기가 모르는 설정과 주석도 그대로 남습니다. 관련 코드는 `src/dts.ts`와 `src/keymap.ts`에 있습니다.
