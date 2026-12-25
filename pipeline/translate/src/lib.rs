//! WGSL to GLSL ES 3.00, for browsers that have no WebGPU. The page writes the shader's text into memory and gets back
//! the text for one entry point with what has to be bound to it.
use naga::{back::glsl, front::wgsl, proc::BoundsCheckPolicies, valid, ShaderStage};

struct Shader { module: naga::Module, info: valid::ModuleInfo }
static mut KEPT: Vec<Option<Shader>> = Vec::new();
static mut OUT: String = String::new();

#[no_mangle]
pub extern "C" fn room(size: usize) -> *mut u8 { let mut v = Vec::<u8>::with_capacity(size); let p = v.as_mut_ptr(); core::mem::forget(v); p }
fn text(at: *mut u8, size: usize) -> String { unsafe { String::from_utf8_unchecked(Vec::from_raw_parts(at, size, size)) } }
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn out_at() -> *const u8 { unsafe { OUT.as_ptr() } }
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn out_size() -> usize { unsafe { OUT.len() } }
#[allow(static_mut_refs)]
fn say(s: String) { unsafe { OUT = s } }

/// Reads a shader. Its number, or -1 and what is wrong with it: line, then message.
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn read(at: *mut u8, size: usize) -> i32 {
  let code = text(at, size);
  let module = match wgsl::parse_str(&code) { Ok(m) => m, Err(e) => { let line = e.location(&code).map(|l| l.line_number).unwrap_or(0); say(format!("{line}\n{}", e.message())); return -1 } };
  let info = match valid::Validator::new(valid::ValidationFlags::all(), valid::Capabilities::all()).validate(&module) {
    Ok(i) => i,
    Err(e) => { let line = e.spans().next().map(|(s, _)| s.location(&code).line_number).unwrap_or(0); let mut m = e.as_inner().to_string(); let mut c = core::error::Error::source(e.as_inner()); while let Some(x) = c { m += ": "; m += &x.to_string(); c = x.source() } say(format!("{line}\n{m}")); return -1 }
  };
  unsafe { KEPT.push(Some(Shader { module, info })); KEPT.len() as i32 - 1 }
}
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn forget(i: usize) { unsafe { if let Some(k) = KEPT.get_mut(i) { *k = None } } }

/// Writes one entry point in GLSL. 0 and the text: lines "t name group binding samplerGroup samplerBinding" for pictures (-1 without a sampler)
/// and "u name group binding" for blocks, an empty line, then the shader. Or 1 and what cannot be said in GLSL.
#[allow(static_mut_refs)]
#[no_mangle]
pub extern "C" fn write(i: usize, fragment: i32, at: *mut u8, size: usize) -> i32 {
  let entry_point = text(at, size);
  let Some(Some(s)) = (unsafe { KEPT.get(i) }) else { say("forgotten".into()); return 1 };
  let options = glsl::Options { version: glsl::Version::Embedded { version: 300, is_webgl: true }, writer_flags: glsl::WriterFlags::ADJUST_COORDINATE_SPACE, binding_map: Default::default(), zero_initialize_workgroup_memory: false };
  let pipeline = glsl::PipelineOptions { shader_stage: if fragment != 0 { ShaderStage::Fragment } else { ShaderStage::Vertex }, entry_point, multiview: None };
  let mut code = String::new();
  let made = glsl::Writer::new(&mut code, &s.module, &s.info, &options, &pipeline, BoundsCheckPolicies::default()).and_then(|mut w| w.write());
  let found = match made { Ok(r) => r, Err(e) => { say(e.to_string()); return 1 } };
  let place = |h: naga::Handle<naga::GlobalVariable>| s.module.global_variables[h].binding.map(|b| (b.group as i32, b.binding as i32)).unwrap_or((-1, -1));
  let mut head = String::new();
  for (name, m) in &found.texture_mapping { let (g, b) = place(m.texture); let (sg, sb) = m.sampler.map(place).unwrap_or((-1, -1)); head += &format!("t {name} {g} {b} {sg} {sb}\n") }
  for (h, name) in &found.uniforms { let (g, b) = place(*h); head += &format!("u {name} {g} {b}\n") }
  say(format!("{head}\n{code}")); 0
}
