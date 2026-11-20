import {
  referenceGgufBytes, referenceGgufUrl, weightQuantizations, type ModelPreset,
} from '../processing/local-llm-hardware/engine'

const hub = 'https://huggingface.co'

function qwenPreset(
  size: string,
  parameterCount: number,
  layers: number,
  kvHeads: number,
  maxContextLength: number,
  configRevision: string,
  ggufRevision: string,
  ggufBytes: Required<ModelPreset['ggufBytes']>,
): ModelPreset {
  const model = `Qwen/Qwen2.5-${size}-Instruct`
  return {
    id: `qwen2.5-${size.toLowerCase()}`,
    name: `Qwen2.5 ${size} Instruct`,
    family: 'Qwen2.5',
    architecture: 'qwen2',
    parameterCount,
    kv: { attention: 'full', layers, kvHeads, keyHeadDimension: 128, valueHeadDimension: 128, maxContextLength },
    supportedQuantizations: weightQuantizations,
    sourceUrl: `${hub}/${model}/tree/${configRevision}`,
    architectureUrl: `${hub}/${model}/blob/${configRevision}/config.json`,
    ggufUrl: `${hub}/${model}-GGUF/tree/${ggufRevision}`,
    ggufBytes,
  }
}

export const localLlmModels: readonly ModelPreset[] = [
  qwenPreset('1.5B', 1_543_714_304, 28, 2, 8192,
    '989aa7980e4cf806f80c7fef2b1adb7bc71aa306', '91cad51170dc346986eccefdc2dd33a9da36ead9',
    { Q4_K_M: 1_117_320_736, Q5_K_M: 1_285_494_304, Q6_K: 1_464_178_720, Q8_0: 1_894_532_128, F16: 3_560_416_288 }),
  qwenPreset('3B', 3_085_938_688, 36, 2, 32768,
    'aa8e72537993ba99e69dfaafa59ed015b17504d1', '7dabda4d13d513e3e842b20f0d435c732f172cbe',
    { Q4_K_M: 2_104_932_768, Q5_K_M: 2_438_740_384, Q6_K: 2_793_410_976, Q8_0: 3_616_088_480, F16: 6_800_646_784 }),
  qwenPreset('7B', 7_615_616_512, 28, 4, 32768,
    'a09a35458c702b33eeacc393d103063234e8bc28', 'bb5d59e06d9551d752d08b292a50eb208b07ab1f',
    { Q4_K_M: 4_683_073_632, Q5_K_M: 5_444_831_360, Q6_K: 6_254_198_880, Q8_0: 8_098_525_408, F16: 15_237_853_536 }),
  {
    id: 'llama-3.1-8b',
    name: 'Llama 3.1 8B Instruct',
    family: 'Llama 3.1',
    architecture: 'llama',
    parameterCount: 8_030_261_248,
    kv: { attention: 'full', layers: 32, kvHeads: 8, keyHeadDimension: 128, valueHeadDimension: 128, maxContextLength: 131072 },
    supportedQuantizations: weightQuantizations,
    sourceUrl: `${hub}/meta-llama/Llama-3.1-8B-Instruct/tree/0e9e39f249a16976918f6564b8830bc894c89659`,
    architectureUrl: `${hub}/unsloth/Meta-Llama-3.1-8B-Instruct/blob/a2856192dd7c25b842431f39c179a6c2c2f627d1/config.json`,
    ggufUrl: referenceGgufUrl,
    ggufBytes: referenceGgufBytes,
  },
  qwenPreset('14B', 14_770_033_664, 48, 8, 32768,
    'cf98f3b3bbb457ad9e2bb7baf9a0125b6b88caa8', 'b466e1f8c07172155743e8e1307507d8a4f91fbd',
    { Q4_K_M: 8_988_110_496, Q5_K_M: 10_508_873_376, Q6_K: 12_124_684_064, Q8_0: 15_701_597_984, F16: 29_547_716_864 }),
  qwenPreset('32B', 32_763_876_352, 64, 8, 32768,
    '5ede1c97bbab6ce5cda5812749b4c0bdf79b18dd', 'a15e3cc10f8bbb2c0af6f8f1f34a32e3b060c09d',
    { Q4_K_M: 19_851_336_384, Q5_K_M: 23_262_157_568, Q6_K: 26_886_155_104, Q8_0: 34_820_885_632, F16: 65_535_971_488 }),
  {
    id: 'llama-3.1-70b',
    name: 'Llama 3.1 70B Instruct',
    family: 'Llama 3.1',
    architecture: 'llama',
    parameterCount: 70_553_706_496,
    kv: { attention: 'full', layers: 80, kvHeads: 8, keyHeadDimension: 128, valueHeadDimension: 128, maxContextLength: 131072 },
    supportedQuantizations: weightQuantizations,
    sourceUrl: `${hub}/meta-llama/Llama-3.1-70B-Instruct/tree/1605565b47bb9346c5515c34102e054115b4f98b`,
    architectureUrl: `${hub}/unsloth/Meta-Llama-3.1-70B-Instruct/blob/1fdd0a465a29664d155aee8a9f77c55a65cc8d5f/config.json`,
    ggufUrl: `${hub}/bartowski/Meta-Llama-3.1-70B-Instruct-GGUF/tree/83fb6e83d0a8aada42d499259bc929d922e9a558`,
    ggufBytes: { Q4_K_M: 42_520_398_400, Q5_K_M: 49_949_821_696, Q6_K: 57_888_148_224, Q8_0: 74_975_054_592 },
  },
]
