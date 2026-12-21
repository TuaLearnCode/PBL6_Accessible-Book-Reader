import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // .tools/ chứa Emscripten SDK + OpenCV (modules/docscan/wasm/build-wasm.ps1), có test riêng của chúng.
    exclude: [...configDefaults.exclude, '.tools/**'],
  },
});
