# Third-party notices

## aella-data-explorer

Parts of the corpus galaxy view (`src/ui/galaxy.ts`, `src/ui/galaxyHtml.ts`) are adapted from [context-labs/aella-data-explorer](https://github.com/context-labs/aella-data-explorer) (MIT).

```
MIT License

Copyright (c) 2025 Inference.net

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Inter (fonts)

`app/assets/fonts/Inter-Regular.ttf`, `Inter-Medium.ttf`, `Inter-SemiBold.ttf`, `Inter-Bold.ttf` — Inter by Rasmus Andersson, licensed under the SIL Open Font License 1.1 (https://rsms.me/inter/). Instanced from the Inter variable font (wght axis) that ships with the local DeepSeek Harness (DSH) UI bundle.

## ONNX Runtime (onnxruntime-react-native)

MIT License — © Microsoft Corporation. The cell-state embedding tab runs the STATE SE-100M ONNX model locally on the device with ONNX Runtime (https://github.com/microsoft/onnxruntime).

## Arc Institute STATE — SE-100M (model, not bundled)

The 细胞 tab can download / import `se100m_selective_int8.onnx`, an ONNX export (selective int8 quantization) of the Arc Institute **State Embedding SE-100M** model (https://huggingface.co/arcinstitute/SE-100M). The model is distributed under the **Arc Research Institute State Model Non-Commercial License** and the **State Model Acceptable Use Policy** (non-commercial use only; attribution required; outputs unrestricted). The model file is not shipped in the APK — the user downloads it into app storage on first use. 仅供研究使用，不构成医疗建议。
