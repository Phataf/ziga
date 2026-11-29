/**
 * Rapport Vitest des tests lents (après trois dépassements du délai de 5 s en CI : PR 84, 89 et 90). Le délai par
 * défaut ne change pas, pour qu'un test bloqué échoue toujours vite ; ce rapport fait seulement ressortir, à la fin de
 * chaque exécution, les tests de plus d'une seconde. En CI (GitHub Actions), chacun devient aussi un avertissement
 * annoté sur son fichier. Un test qui en a besoin reçoit un délai explicite (`it(nom, { timeout: 60_000 }, fn)`).
 */
import { relative } from 'node:path';

const SLOW_MS = 1_000;

/** @implements {import('vitest/node').Reporter} */
export default class SlowTestsReporter {
	/** @type {{ file: string; line: number | undefined; name: string; ms: number; timeout: number | undefined }[]} */
	#slow = [];

	/** @param {import('vitest/node').TestCase} test */
	onTestCaseResult(test) {
		const duration = test.diagnostic()?.duration ?? 0;
		if (duration <= SLOW_MS) return;
		this.#slow.push({
			file: relative(process.cwd(), test.module.moduleId),
			line: test.location?.line,
			name: test.fullName,
			ms: Math.round(duration),
			timeout: test.options.timeout
		});
	}

	onTestRunEnd() {
		if (!this.#slow.length) return;
		const sorted = [...this.#slow].sort((a, b) => b.ms - a.ms);
		const lines = sorted.map(
			(t) => `  ${String(t.ms).padStart(6)} ms  ${t.file} > ${t.name}${t.timeout ? ` (délai ${t.timeout} ms)` : ''}`
		);
		process.stdout.write(`\nTests de plus d'une seconde (${sorted.length}) :\n${lines.join('\n')}\n`);
		if (process.env.GITHUB_ACTIONS === 'true') {
			for (const t of sorted) {
				const where = `file=${t.file}${t.line ? `,line=${t.line}` : ''}`;
				process.stdout.write(`::warning ${where},title=Test lent (${t.ms} ms)::${t.name.replace(/\r?\n/g, ' ')}\n`);
			}
		}
	}
}
