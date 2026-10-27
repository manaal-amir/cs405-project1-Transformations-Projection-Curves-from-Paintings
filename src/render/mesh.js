// src/render/mesh.js
// Flat-colour mesh pipeline. Cube geometry comes from geometry.js.
// Structure mirrors render/painting.js: vertex buffer → uniform buffer →
// bind group → pipeline → draw().

import meshWGSL from './shaders/mesh.wgsl?raw';
import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

export class Mesh {
  /**
   * @param {import('./gpu.js').Gpu} gpu
   * @param {Float32Array} vertexData  interleaved [x,y,z, nx,ny,nz] per vertex
   * @param {[number, number, number]} color  linear RGB in [0,1]
   */
  constructor(gpu, vertexData, color = [0.8, 0.5, 0.2]) {
    const { device } = gpu;
    this.gpu = gpu;
    this.vertexCount = vertexData.length / 6; // 6 floats per vertex

    this.vertices = device.createBuffer({
      label: 'mesh vertices',
      size: vertexData.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.vertices, 0, vertexData);

    // Uniform: mvp (64 bytes) + model (64 bytes) + color (16 bytes) = 144 bytes.
    // WebGPU uniform buffers need 16-byte alignment; 144 is aligned.
    this.uniforms = device.createBuffer({
      label: 'mesh uniforms',
      size: 144,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.uniformData = new Float32Array(36);
    this.color = color;

    const module = createShader(device, meshWGSL, 'mesh');
    this.pipeline = device.createRenderPipeline({
      label: 'mesh',
      layout: 'auto',
      vertex: {
        module, entryPoint: 'vs',
        buffers: [{
          arrayStride: 6 * 4,
          attributes: [
            { shaderLocation: 0, offset: 0,     format: 'float32x3' }, // position
            { shaderLocation: 1, offset: 3 * 4, format: 'float32x3' }, // normal
          ],
        }],
      },
      fragment: {
        module, entryPoint: 'fs',
        targets: [{ format: gpu.viewFormat }],
        constants: fragmentConstants(gpu),
      },
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
    });

    this.bindGroup = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniforms } }],
    });
  }

  /**
   * @param {GPURenderPassEncoder} pass
   * @param {Float32Array} mvp    P · V · M
   * @param {Float32Array} model  M (for lighting in world space)
   * @param {import('./renderer.js').Renderer} renderer
   */

    destroy() {
    this.vertices?.destroy();
    this.uniforms?.destroy();
  }
  
  draw(pass, mvp, model, renderer) {
    this.uniformData.set(mvp, 0);
    this.uniformData.set(model, 16);
    this.uniformData[32] = this.color[0];
    this.uniformData[33] = this.color[1];
    this.uniformData[34] = this.color[2];
    this.uniformData[35] = 1.0;
    this.gpu.device.queue.writeBuffer(this.uniforms, 0, this.uniformData);

    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(this.vertexCount);
    renderer.countDraw(this.vertexCount);
  }
}