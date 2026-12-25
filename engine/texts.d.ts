// What a game may keep in files of their own and import as text: import glow from './glow.wgsl'. The build (tools/build.mjs) packs the same kinds.
declare module '*.wgsl' { const text: string; export default text }
declare module '*.glsl' { const text: string; export default text }
declare module '*.html' { const text: string; export default text }
declare module '*.css' { const text: string; export default text }
declare module '*.md' { const text: string; export default text }
