# The translator for browsers without WebGPU

`engine/gpu/wgsl.wasm` turns the engine's shaders (WGSL) into WebGL's (GLSL ES 3.00) while a game starts in a browser that has no WebGPU. It is [naga](https://github.com/gfx-rs/wgpu/tree/trunk/naga) (MIT or Apache-2.0) with only its WGSL reader and its GLSL writer, and a door of six functions (`src/lib.rs`). Every game carries it: 330 KB packed, unpacked only when it is needed.

To build it again, with Rust and Node at hand:

```bash
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown --target-dir /tmp/wgsl
npx --package=binaryen@134 wasm-opt -Oz --converge --strip-debug --strip-producers --enable-bulk-memory --enable-bulk-memory-opt --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int --enable-multivalue --enable-reference-types /tmp/wgsl/wasm32-unknown-unknown/release/wgsl.wasm -o ../../engine/gpu/wgsl.wasm
```
