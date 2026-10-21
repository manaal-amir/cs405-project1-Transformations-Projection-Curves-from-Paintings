// src/render/line.js
// Line-list pipeline for debug drawings (wireframes, axes, curves).
// Uniform: mvp (64 bytes) + color (16 bytes) = 80 bytes.

import lineWGSL from './shaders/line.wgsl?raw';
import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

export class LineMesh {
  constructor(gpu, vertexData, color = [1, 1, 1]) {
    const { device } = gpu;
    this.gpu = gpu;
    this.vertexCount = vertexData.length / 3;

    this.vertices = device.createBuffer({
      label: 'line vertices',
      size: vertexData.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.vertices, 0, vertexData);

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
        format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always', // <--- THIS MUST BE 'always'
      },
    });

    this.bindGroup = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniforms } }],
    });
  }

  draw(pass, mvp, renderer) {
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