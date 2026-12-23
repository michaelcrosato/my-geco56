# Surfaces and light: how the files are made and read

`node pipeline/fetch-surfaces.mjs` fetches the scans the recipes name. `node pipeline/materials.mjs` builds everything from `.cache/src` (about 4 minutes; `materials|hdris|flipbooks|textures [name …]` builds a part, `sheets [part]` draws labelled pictures into `.cache/sheets`). Recipes: `recipes.mjs` (materials), `light.mjs`, `flipbook.mjs`, `fluid.mjs`, `noise.mjs`, `planets.mjs`. Every file is WebP, made for `createImageBitmap(…, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })` and `texture.flipY = false`.

## Materials · `texture:<name>/color|normal|orm|glow`, `material:<name>`
- **First row is v = 0**: v runs up, so walls stand the right way round. In a picture viewer the files look upside down.
- `color` sRGB. `normal` linear, red to +u, green to +v (OpenGL). `orm` linear: red occlusion, green roughness, blue **metal** when the meta has `metal: 1`, else **height** 0..1 (meta `height: 'orm.b'`; it is multiplied by a metalness of 0, so it never shows).
- `glow` sRGB, only where the meta has `glow` (its strength): emissive map. `cut`: colour has holes in alpha; `cut` is the alpha test for screens without multisampling. With multisampling use `alphaToCoverage` and no alpha test: it keeps thin wires visible at a distance.
- Meta: `tile` metres a repeat, `bump` for `normalScale` (needed: relief is stored stretched), `avg` average colour, `rough` average roughness, `use` ground rock path wall roof wood floor fabric metal tech facade toy pattern misc.
- Height-blended layers: `w[i] += height[i] * 0.5; k = max(0, w[i] - max(w) + 0.2)`, then divide by the sum of k.

## Environments · `hdri:<name>` (1024 × 512, for light), `hdri:<name>/backdrop` (2048 × 1024, to look at)
A stored value v is light **x = (2^(v·A) − 1) · B** with `[A, B] = meta.hdr`, each picture its own. First row is straight up; the middle of the picture is +X and a quarter further right +Z, as three.js maps panoramas. The sun is not in the light picture: `sunDir` (at least 9° high, so shadows stay usable; `sunDisc` is where it really stands when lower), `sunColor` (linear), `sunPower` (DirectionalLight intensity), `sunSoft` 0 crisp .. 1 no visible sun. `sky`, `ground`, `horizon` are average light, linear: use `horizon` for the air colour. Skies without a landscape have a plain ground in the light picture and haze below the horizon in the backdrop. Scale: a white wall in full sun is about 1.

```ts
/** renderer.setEnvironment(unpackLight(gl, await g.assets.decodeTexture('hdri', name), meta.hdr).texture) */
export function unpackLight(gl: WebGLRenderer, packed: Texture, hdr: [number, number]) {
  const { width, height } = packed.image as ImageBitmap, to = new WebGLRenderTarget(width, height, { type: HalfFloatType, depthBuffer: false })
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ glslVersion: GLSL3, depthTest: false, uniforms: { t: { value: packed }, h: { value: new Vector2(...hdr) } },
    vertexShader: 'out vec2 q; void main() { q = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: 'uniform sampler2D t; uniform vec2 h; in vec2 q; out vec4 o; void main() { o = vec4( ( exp2( textureLod( t, vec2( q.x, 1.0 - q.y ), 0.0 ).rgb * h.x ) - 1.0 ) * h.y, 1.0 ); }' }))
  gl.setRenderTarget(to); gl.render(quad, new OrthographicCamera(-1, 1, 1, -1, 0, 1)); gl.setRenderTarget(null)
  to.texture.mapping = EquirectangularReflectionMapping; return to
}
// Backdrop, in the sky's shader (textureLod, or the seam shows): d is the direction looked at.
// vec2 q = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, 0.5 - asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 );
// vec3 light = ( exp2( textureLod( tBack, q, 0.0 ).rgb * uHdr.x ) - 1.0 ) * uHdr.y;
```

## Flipbooks · `flipbook:<name>`
Frame 0 is top left, then along the rows (`cols`, `rows`, `frames`, `fps`, `loop`; `fps: 0` are still variants). With flipY = false: `uv = (vec2(mod(f, cols), floor(f / cols)) + vec2(p.x, 1.0 - p.y)) / vec2(cols, rows)`, p.y up. `foot`: it stands on the lower edge. `aspect`: width by height of a frame.
- Colours are sRGB; after decoding multiply by `peak`. `blend: 'premultiplied'`: colour is already multiplied by the cover in alpha (ONE, ONE_MINUS_SRC_ALPHA). `blend: 'add'`: only light, no alpha (ONE, ONE; in bright daylight also cover the background by about half the brightness).
- `grey: true`: multiply by any colour. `heat: true`: a temperature t (linear); `pow(vec3(t), mix(vec3(4.5), vec3(1.0), tint)) * peak` turns any tint into fire of that colour: orange `1, .55, .18`, frost `.2, .6, 1`, poison `.4, 1, .2`, arcane `.7, .3, 1`.

## Small textures · `texture:noise_* water_* planet_* color_ramps lens_dirt`
Tiling and linear unless the meta says otherwise; `about` in the catalogue says what each channel holds. Planets are equirect for `SphereGeometry` (first row is the south pole). `flipbook:water_caustics_loop` tiles inside every frame and has a rim (`rim`, a share of the frame) to read across: `uv = (cell + rim + fract(p) * (1.0 - 2.0 * rim)) / vec2(cols, rows)`.
