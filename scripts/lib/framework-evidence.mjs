// framework-evidence.mjs — the runner's view of the Framework evidence assembly. The implementation now
// lives in public/js/data/framework-evidence-shared.js (PURE), so the scheduled batch runner and the
// Worker's on-demand "Regenerate" generator share one definition and cannot drift about what a company's
// answer is read from. This file is kept as the runner's import path (scripts/answer-framework.mjs).
export * from '../../public/js/data/framework-evidence-shared.js';
