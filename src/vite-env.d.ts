/// <reference types="vite/client" />

declare module '*.py?raw' {
  const src: string;
  export default src;
}

declare module '*.ahk?raw' {
  const src: string;
  export default src;
}

declare module '*.md?raw' {
  const src: string;
  export default src;
}

declare module '*.rs?raw' {
  const src: string;
  export default src;
}

declare module '*.glsl?raw' {
  const src: string;
  export default src;
}
