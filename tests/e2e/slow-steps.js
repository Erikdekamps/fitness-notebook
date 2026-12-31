/**
 * Says in the log what a failed test spent its time on: its slowest steps, and any that never ended.
 * Without it a test that ran out of time on GitHub only says that it did.
 */
const SHOWN = 5;

/** Every step of a test, also the ones inside a helper or an expect. */
const flat = (steps) => steps.flatMap((step) => [step, ...flat(step.steps)]);

/** The lines to print for the steps of a test that started at `start`: the slowest first, never ended before that. */
export function slowest(steps, start) {
  const took = (step) => (step.duration < 0 ? Infinity : step.duration);
  return flat(steps)
    .filter((step) => ['pw:api', 'expect'].includes(step.category))
    .sort((a, b) => took(b) - took(a))
    .slice(0, SHOWN)
    .map((step) => {
      const time = step.duration < 0 ? 'never ended' : `${(step.duration / 1000).toFixed(1)} s`;
      const { file = '', line = 0 } = step.location || {};
      return `${time}, after ${((step.startTime.getTime() - start) / 1000).toFixed(1)} s: ${step.title} (${file.split('/').pop()}:${line})`;
    });
}

export default class SlowSteps {
  onTestEnd(test, result) {
    if (result.status === 'passed' || result.status === 'skipped') return;
    console.log([`      The slowest steps of "${test.title}":`, ...slowest(result.steps, result.startTime.getTime()).map((line) => `        ${line}`)].join('\n'));
  }

  printsToStdio() {
    return true;
  }
}
