// A picture from the web, made ready for the page in one pass on the GPU: shrunk
// to the size it is drawn at, flattened onto white (the page is white, and the
// tablet has no alpha), and made gray, as the tablet shows it.

import {
  compileFragmentProgram,
  createRenderPipeline,
  createShaderTarget,
  createTexture,
  destroyTexture,
  glsl,
  limits,
  renderTarget,
  type TextureId,
} from "@solidrt/core/gpu"
import { decodeImage } from "flux:image"

export type Picture = { texture: TextureId; width: number; height: number }

// Each pixel is the average of the source pixels that it covers, each counted for
// the part that it covers: <texture> reads only the pixels nearest to a point, so a
// large photo would get jagged edges. The gray is the one of remlink (rgbaToGray).
const PICTURE = glsl`
uniform sampler2D uSource;

void main() {
  vec2 step = vec2(textureSize(uSource, 0)) / iResolution;
  vec2 from = floor(vUV * iResolution) * step;
  vec2 to = from + step;
  ivec2 first = ivec2(from);
  ivec2 end = min(ivec2(ceil(to)), textureSize(uSource, 0));
  vec4 sum = vec4(0.0);
  float covered = 0.0;
  for (int y = first.y; y < end.y; y++) {
    float h = min(to.y, float(y + 1)) - max(from.y, float(y));
    for (int x = first.x; x < end.x; x++) {
      float area = h * (min(to.x, float(x + 1)) - max(from.x, float(x)));
      sum += area * texelFetch(uSource, ivec2(x, y), 0);
      covered += area;
    }
  }
  vec4 color = sum / covered;
  float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114)) + (1.0 - color.a);
  fragColor = vec4(vec3(gray), 1.0);
}
`

let pipeline: ReturnType<typeof createRenderPipeline> | undefined

/**
 * Decodes an image file into a texture that fits in the maximum size, and is never
 * larger than the image. The caller destroys the texture. Throws when the file is not
 * an image, or, with "limit" in the message, when it has too many pixels.
 */
export function pictureTexture(bytes: Uint8Array, maxWidth: number, maxHeight: number): Picture {
  let image = decodeImage(bytes)
  if (Math.max(image.width, image.height) > limits.maxTextureSize) {
    throw new Error(`${image.width} x ${image.height} pixels is over the limit of the GPU`)
  }
  let scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
  let width = Math.max(1, Math.round(image.width * scale))
  let height = Math.max(1, Math.round(image.height * scale))
  pipeline ??= createRenderPipeline(compileFragmentProgram(PICTURE, { label: "picture" }), { label: "picture" })
  let source = createTexture(image.data, image.width, image.height, { autoFree: false, label: "picture-source" })
  try {
    // Manual, so it is drawn one time and stays as it is without its source.
    let texture = createShaderTarget(pipeline, width, height, null, {
      textures: { uSource: source },
      render: "manual",
      autoFree: false,
      label: "picture",
    })
    renderTarget(texture)
    return { texture, width, height }
  } finally {
    destroyTexture(source)
  }
}
