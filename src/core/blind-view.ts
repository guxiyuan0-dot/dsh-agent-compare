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


/** True only for backend-authored messages that explicitly confirm no file changes. */
export function noChangeMessage(error: StageError | undefined): boolean {
  if (!error) return false
  const firstLine = error.message.split('\n', 1)[0] ?? ''
  if (error.stage === 'sealing') {
    return firstLine === 'Agent 没有改动任何文件。'
      || /^超出生成时间预算（\d+ 分钟）时还没有改动任何文件。$/.test(firstLine)
  }
  if (error.stage === 'generating') {
    return firstLine === '已达每版 token 阈值，停止时没有文件改动。'
      || firstLine === '宿主在这一步进行时停止了；副本里没有改动任何文件。'
      || firstLine === MODEL_FAILURE
  }
  return false
}

function errorOf(error: StageError | undefined): StageError | undefined {
  if (!error) return undefined
  const firstLine = error.message.split('\n', 1)[0] ?? ''
  if (noChangeMessage(error)) {
    if (error.stage === 'generating' && firstLine === MODEL_FAILURE) {
      return { stage: error.stage, message: `${MODEL_FAILURE}服务的原始返回在揭晓后显示。` }
    }
    return { stage: error.stage, message: firstLine }
  }
  // This is a backend-authored setup status, not arbitrary process output.
  if (error.stage === 'preparing'
    && firstLine === '项目包管理器未就绪：pnpm 未报告可确认的版本；未请求模型。') {
    return { stage: error.stage, message: firstLine }
  }
  if (error.stage === 'generating' && error.message.startsWith(MODEL_FAILURE)) {
    return { stage: error.stage, message: `${MODEL_FAILURE}服务的原始返回在揭晓后显示。` }
  }
  if (error.stage === 'sealing') {
    const code = firstLine.match(/\b(ENOSPC|EACCES|EPERM|ETIMEDOUT|ENAMETOOLONG)\b/)?.[1]
    const safe: Record<string, string> = {
      ENOSPC: '磁盘空间不足，系统无法完成文件封存或写入。',
      EACCES: '系统没有足够的文件或目录权限，无法完成当前操作。',
      EPERM: '系统没有足够的文件或目录权限，无法完成当前操作。',
      ETIMEDOUT: '等待超时。请检查任务范围或调整时限。',
      ENAMETOOLONG: '文件路径过长。请使用较短的副本根目录。',
    }
    return { stage: error.stage, message: code ? safe[code]! : firstLine.startsWith('ENOENT:') ? '改动封存未能完成；详细错误信息在揭晓后显示。' : '封存未完成。请先保留副本，核对改动后再清理。' }
  }
  const labels: Record<string, string> = { preparing: '副本准备', generating: '生成', installing: '依赖安装', verifying: '检查与构建', previewing: '页面启动与验收' }
  return { stage: error.stage, message: `${labels[error.stage] ?? '当前步骤'}未能完成；详细错误信息在揭晓后显示。` }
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
