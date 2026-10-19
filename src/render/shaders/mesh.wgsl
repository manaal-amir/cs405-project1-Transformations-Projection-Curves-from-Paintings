// src/render/shaders/mesh.wgsl
// Flat colour + directional light. Linear colour, encoded via toOutput().

struct Uniforms {
  mvp   : mat4x4f,
  model : mat4x4f,
  color : vec4f,
};
@group(0) @binding(0) var<uniform> u : Uniforms;

struct VSOut {
  @builtin(position) pos : vec4f,
  @location(0) normal : vec3f,
};

@vertex
fn vs(@location(0) position : vec3f,
      @location(1) normal : vec3f) -> VSOut {
  var out : VSOut;
  out.pos = u.mvp * vec4f(position, 1.0);
  out.normal = normalize((u.model * vec4f(normal, 0.0)).xyz);
  return out;
}

@fragment
fn fs(in : VSOut) -> @location(0) vec4f {
  let L = normalize(vec3f(0.4, 0.7, 0.6));
  let ndotl = max(dot(in.normal, L), 0.0);
  let ambient = 0.35;
  let light = ambient + 0.75 * ndotl;
  let col = u.color.rgb * light;
  return toOutput(vec4f(col, 1.0));
}