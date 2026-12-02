// framework-llm.mjs — the batch runner's import path for the Framework AI-answer transport. The
// implementation now lives in worker/framework-answer-model.mjs (Worker-safe, no module-scope
// process.env), so the scheduled batch runner (scripts/answer-framework.mjs) and the Worker's on-demand
// "Regenerate" route share one Bedrock client and cannot drift. This file resolves the model id from the
// runner's own process.env (the batch's FRAMEWORK_BEDROCK_MODEL / BEDROCK_MODEL_ID override) for the
// store's `model` field; the per-call client resolves it the same way from whatever env it is handed.
import { answerModelCall, frameworkModel, FRAMEWORK_MODEL_DEFAULT } from '../../worker/framework-answer-model.mjs';

export { answerModelCall, frameworkModel, FRAMEWORK_MODEL_DEFAULT };
export const FRAMEWORK_MODEL = frameworkModel(process.env);
