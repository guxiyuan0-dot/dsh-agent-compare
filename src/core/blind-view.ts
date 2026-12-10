import type { Candidate, CheckResult, StageError, VerificationAttempt } from './types.ts'
import { MODEL_FAILURE } from './text.ts'

function checksOf(checks: CheckResult[] | undefined): CheckResult[] | undefined {
  return checks?.map(({ tail: _tail, reason, steps, ...facts }) => ({
    ...facts, tail: '',
    ...(reason === undefined ? {} : { reason: facts.outcome === 'skipped' ? '检查未运行；详细说明在揭晓后显示' : facts.outcome === 'passed' ? '检查已完成；详细日志在揭晓后显示' : '检查未通过；详细日志在揭晓后显示' }),
    ...(steps ? { steps: steps.map(({ label, ok }) => ({ label, ok })) } : {}),
  }))
}

function installOf(install: Candidate['install']): Candidate['install'] {
  if (!install) return undefined
  const safe = { ...install }
  if (install.failure) { const { diagnostic: _diagnostic, ...failure } = install.failure; safe.failure = failure }
  if (install.runtime) { const { windowsProcessCompat: _compatibility, ...runtime } = install.runtime; safe.runtime = runtime }
  return safe
}

function errorOf(error: StageError | undefined): StageError | undefined {
  if (!error) return undefined
  // Only expose stable, non-candidate-specific diagnostics before reveal.
  // Arbitrary exception text can contain a strategy name, model/provider name,
  // generated prose, paths, or test canaries, so it must remain private.
  const safeName = new Set(['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'SystemError'])
  const name = error.name && safeName.has(error.name) ? error.name : undefined
  const safeCodes = new Set(['ENOSPC', 'EACCES', 'EPERM', 'EBUSY', 'ENOENT', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EEXIST', 'ENOTDIR', 'EISDIR'])
  const code = error.code && safeCodes.has(error.code) ? error.code : undefined
  if (error.stage === 'sealing' && error.message.includes('没有改动任何文件')) {
    return { stage: error.stage, ...(name ? { name } : {}), ...(code ? { code } : {}), message: error.message.split('\nAgent 的说明：')[0]!.split('\n')[0]! }
  }
  if (error.stage === 'generating' && error.message.startsWith(MODEL_FAILURE)) {
    return { stage: error.stage, ...(name ? { name } : {}), message: `${MODEL_FAILURE}服务的原始返回在揭晓后显示。` }
  }
  const labels: Record<string, string> = { preparing: '副本准备', generating: '生成', sealing: '改动封存', installing: '依赖安装', verifying: '检查与构建', previewing: '页面启动与验收' }
  const messages: Record<string, string> = {
    ENOSPC: '磁盘空间不足，操作无法完成。', EACCES: '文件或目录访问权限不足。', EPERM: '当前操作被系统权限阻止。',
    EBUSY: '需要操作的文件或目录正被其他进程占用。', ENOENT: '需要的文件或目录不存在。',
    ECONNRESET: '网络连接被重置。', ETIMEDOUT: '网络请求超时。', ECONNREFUSED: '连接被目标服务拒绝。',
    EEXIST: '目标文件或目录已存在。', ENOTDIR: '路径中的某一部分不是目录。', EISDIR: '目标路径是目录而不是文件。',
  }
  const message = code && messages[code] ? messages[code]! : `${labels[error.stage] ?? '当前步骤'}未能完成；完整错误信息在揭晓后显示。`
  return { stage: error.stage, ...(name ? { name } : {}), ...(code ? { code } : {}), message }
}

/** Evidence safe for an active blind comparison; the durable record stays intact. */
export function blindEvidence(candidate: Candidate): Pick<Candidate, 'install' | 'checks' | 'error' | 'verificationHistory' | 'progress' | 'generation' | 'verdict'> {
  const { progress, generation, verdict } = candidate
  return {
    ...(candidate.install ? { install: installOf(candidate.install) } : {}),
    ...(candidate.checks ? { checks: checksOf(candidate.checks) } : {}),
    ...(candidate.error ? { error: errorOf(candidate.error) } : {}),
    ...(candidate.verificationHistory ? { verificationHistory: candidate.verificationHistory.map((attempt): VerificationAttempt => ({
      recordedAt: attempt.recordedAt,
      ...(attempt.durationMs === undefined ? {} : { durationMs: attempt.durationMs }),
      ...(attempt.install ? { install: installOf(attempt.install) } : {}),
      ...(attempt.checks ? { checks: checksOf(attempt.checks) } : {}),
      ...(attempt.error ? { error: errorOf(attempt.error) } : {}),
    })) } : {}),
    ...(progress ? { progress: { steps: progress.steps, lastActivityAt: progress.lastActivityAt, ...(progress.lastAction ? { lastAction: '正在处理项目' } : {}) } } : {}),
    ...(generation ? { generation: { ended: generation.ended } } : {}),
    ...(verdict ? { verdict: {
      eligible: verdict.eligible,
      reasons: verdict.reasons.map(reason => reason.startsWith('改动了验收相关文件：') ? '改动了验收相关文件；详细路径在揭晓后显示' : reason.startsWith('验收过程中副本多出了未封存的改动：') ? '验收过程中副本多出了未封存的改动；详细路径在揭晓后显示' : reason),
      warnings: verdict.warnings.map(warning => warning.startsWith('Agent 没有正常结束') ? 'Agent 没有正常结束；以上结论针对已写的文件' : warning.startsWith('页面加载检查没有运行') ? '页面加载检查没有运行；详细说明在揭晓后显示' : warning),
    } } : {}),
  }
}
