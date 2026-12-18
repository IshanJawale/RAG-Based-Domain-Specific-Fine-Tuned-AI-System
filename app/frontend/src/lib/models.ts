/** "Qwen3-VL-4B-Legal (Fine-Tuned)" -> "Qwen3-VL-4B-Legal" */
export function shortModel(name: string): string {
  return name.replace(/\s*\(.*\)\s*$/, '').trim();
}
