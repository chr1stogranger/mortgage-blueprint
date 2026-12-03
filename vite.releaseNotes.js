// Vite plugin: stamps the build with its commit (__BUILD_SHA__) and writes
// /version.json with the recent commits on this branch, for the Update pill's
// "What's new" hover card (src/lib/releaseNotes.js). Never fails a build: no
// git, no history -> a version.json with just this commit.
import { execSync } from 'node:child_process'
import process from 'node:process'
import { notesFromCommits } from './src/lib/releaseNotes.js'

const WINDOW = 60

function git(cmd, timeout = 10000) {
  try { return execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout }).trim() } catch { return '' }
}

function readCommits() {
  // Vercel clones shallow; reach back far enough to cover a tab left open a while.
  if (git('rev-parse --is-shallow-repository') === 'true') git(`fetch --deepen=${WINDOW} --quiet`, 20000)
  const log = git(`log -n ${WINDOW} --format=%H%x09%s`)
  const commits = log ? log.split('\n').map(l => { const i = l.indexOf('\t'); return { sha: l.slice(0, i), subject: l.slice(i + 1) } }) : []
  const head = process.env.VERCEL_GIT_COMMIT_SHA || (commits[0] && commits[0].sha) || git('rev-parse HEAD') || ''
  if (!commits.length && head) commits.push({ sha: head, subject: (process.env.VERCEL_GIT_COMMIT_MESSAGE || '').split('\n')[0] })
  return { head, commits }
}

// The version.json production is serving now (Vercel builds only), or null.
async function livePriorVersion() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (!host) return null
  try {
    const res = await fetch(`https://${host}/version.json?_=${Date.now()}`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    const v = await res.json()
    return Array.isArray(v.shas) && Array.isArray(v.notes) ? v : null
  } catch { return null }
}

export default function releaseNotesPlugin() {
  let info = null
  const load = () => (info ||= readCommits())
  return {
    name: 'release-notes',
    config(_cfg, { command }) {
      const sha = command === 'build' ? load().head : ''
      return { define: { __BUILD_SHA__: JSON.stringify(sha) } }
    },
    async generateBundle() {
      const { head, commits } = load()
      const version = { sha: head, builtAt: new Date().toISOString(), shas: commits.map(c => c.sha), notes: notesFromCommits(commits) }
      // Vercel clones only the last few commits, so carry the live version.json's
      // history forward: the list keeps WINDOW commits whatever the clone depth.
      const prior = await livePriorVersion()
      if (prior) {
        const have = new Set(version.shas)
        for (const sha of prior.shas) { if (version.shas.length >= WINDOW) break; if (!have.has(sha)) { version.shas.push(sha); have.add(sha) } }
        const keep = new Set(version.shas), noted = new Set(version.notes.map(n => n.sha))
        for (const n of prior.notes) if (keep.has(n.sha) && !noted.has(n.sha)) version.notes.push(n)
      }
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(version) })
    },
  }
}
