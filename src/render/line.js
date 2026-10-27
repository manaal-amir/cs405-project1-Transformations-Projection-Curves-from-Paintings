// src/render/line.js
// Line-list pipeline for debug drawings (wireframes, axes, curves).
// Persistent: create once, call set(data) when the points change, draw() every frame.
// Uniform: mvp (64 bytes) + color (16 bytes) = 80 bytes.

import lineWGSL from './shaders/line.wgsl?raw';
import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

/** Convert a flat polyline [x,y,z, x,y,z, ...] into line-list pairs. */
export function stripToList(flat) {
  const n = flat.length / 3;
  if (n < 2) return new Float32Array(0);
  const out = new Float32Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) {
    out.set(flat.subarray(i * 3, i * 3 + 3), i * 6);
    out.set(flat.subarray((i + 1) * 3, (i + 1) * 3 + 3), i * 6 + 3);
  }
  return out;
}

export class LineMesh {
  constructor(gpu, vertexData = new Float32Array(0), color = [1, 1, 1]) {
    const { device } = gpu;
    this.gpu = gpu;
    this.vertexCount = 0;
    this.capacity = 0;
    this.vertices = null;
    this.set(vertexData);

    this.uniforms = device.createBuffer({
      label: 'line uniforms',
      size: 80,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.uniformData = new Float32Array(20);
    this.color = color;

    const module = createShader(device, lineWGSL, 'line');
    this.pipeline = device.createRenderPipeline({
      label: 'line',
      layout: 'auto',
      vertex: {
        module, entryPoint: 'vs',
        buffers: [{
          arrayStride: 3 * 4,
          attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
        }],
      },
      fragment: {
        module, entryPoint: 'fs',
        targets: [{ format: gpu.viewFormat }],
        constants: fragmentConstants(gpu),
      },
      primitive: { topology: 'line-list' },
      depthStencil: {
        format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'less-equal',
      },
    });

    this.bindGroup = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniforms } }],
    });
  }

  /** Replace the vertex data (flat xyz, line-list pairs). Grows the buffer if needed. */
  set(vertexData) {
    const { device } = this.gpu;
    this.vertexCount = vertexData.length / 3;
    if (vertexData.byteLength > this.capacity) {
      this.vertices?.destroy();
      this.capacity = Math.max(vertexData.byteLength * 2, 1024);
      this.vertices = device.createBuffer({
        label: 'line vertices',
        size: this.capacity,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
    }
    if (vertexData.byteLength > 0) device.queue.writeBuffer(this.vertices, 0, vertexData);
  }

  destroy() {
    this.vertices?.destroy();
    this.uniforms?.destroy();
  }

  draw(pass, mvp, renderer) {
    if (this.vertexCount < 2) return;
    this.uniformData.set(mvp, 0);
    this.uniformData[16] = this.color[0];
    this.uniformData[17] = this.color[1];
    this.uniformData[18] = this.color[2];
    this.uniformData[19] = 1.0;
    this.gpu.device.queue.writeBuffer(this.uniforms, 0, this.uniformData);

    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(this.vertexCount);
    renderer.countDraw(this.vertexCount);
  }
}