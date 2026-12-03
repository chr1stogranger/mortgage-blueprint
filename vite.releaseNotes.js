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

export default function releaseNotesPlugin() {
  let info = null
  const load = () => (info ||= readCommits())
  return {
    name: 'release-notes',
    config(_cfg, { command }) {
      const sha = command === 'build' ? load().head : ''
      return { define: { __BUILD_SHA__: JSON.stringify(sha) } }
    },
    generateBundle() {
      const { head, commits } = load()
      const version = { sha: head, builtAt: new Date().toISOString(), shas: commits.map(c => c.sha), notes: notesFromCommits(commits) }
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(version) })
    },
  }
}
