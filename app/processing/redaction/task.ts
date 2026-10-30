import type { ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { REDACTION_LIMITS, RedactionError } from './validation'
import { processTextTask, type TextRedactionTask, type TextRedactionResult } from './jobs'

export async function runTextRedaction(task: TextRedactionTask, context: ProcessorContext = {}): Promise<TextRedactionResult> {
  context.signal?.throwIfAborted()
  if (task.text.length <= REDACTION_LIMITS.mainThreadCharacters) return processTextTask(task)
  const worker = new Worker(new URL('./redaction.worker.ts', import.meta.url), { type: 'module' })
  const client = new WorkerClient<TextRedactionTask, TextRedactionResult>(worker)
  let timedOut = false
  const timeout = setTimeout(() => { timedOut = true; client.dispose() }, REDACTION_LIMITS.taskMilliseconds)
  try { return await client.run(task, context) }
  catch (cause) { if (timedOut) throw new RedactionError('timeout'); throw cause }
  finally { clearTimeout(timeout); client.dispose() }
}
