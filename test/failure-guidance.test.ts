import { describe, expect, it } from 'vitest'
import { failureCodeExplanation, failureErrorTypeLabel, failureGuidance, failureKindLabel, failureSummaryText } from '../src/client/failure-guidance.ts'

describe('failure guidance', () => {
  it('separates the backend summary from the next action', () => {
    const result = failureGuidance({
      kind: 'network',
      summary: '包服务连接或证书检查失败',
      hint: '检查网络、registry、代理和证书；连接恢复后可重新验收原候选。',
      code: 'ECONNRESET',
    }, false, true, true)

    expect(result).toEqual({
      happened: '包服务连接或证书检查失败',
      nextStep: '检查网络、registry、代理和证书；连接恢复后可重新验收原候选。',
      retention: '已经封存的代码和验收依据仍然保留，可以重新验收。',
    })
    expect(result.happened).not.toBe(result.nextStep)
  })

  it('uses backend-classified lockfile guidance without offering retry of the same candidate', () => {
    const result = failureGuidance({
      kind: 'lockfile',
      summary: '锁文件与依赖定义不一致',
      hint: '先让依赖声明与锁文件保持一致，再开始新的比较。',
    }, false, false, true)

    expect(result.happened).toBe('锁文件与依赖定义不一致')
    expect(result.nextStep).toContain('开始新的比较')
    expect(result.retention).toContain('候选文件和补丁记录仍然保留')
    expect(result.retention).toContain('不允许重新验收')
  })

  it('does not infer a cause from arbitrary error text', () => {
    const result = failureGuidance(undefined, undefined, undefined)
    expect(result.happened).toContain('当前阶段')
    expect(result.nextStep).toContain('无法确定具体原因')
    expect(result.nextStep).not.toMatch(/磁盘|权限|文件占用/)
    expect(result.retention).toContain('无法确认')
  })

  it('reports partial changes only when the backend says the copy is salvageable', () => {
    const result = failureGuidance(undefined, true, false)
    expect(result.nextStep).toContain('先验收')
    expect(result.retention).toContain('改动仍然保留')
  })

  it('reports sealed files only when verification retry is allowed', () => {
    const result = failureGuidance(undefined, false, true, true)
    expect(result.nextStep).toContain('重新验收')
    expect(result.retention).toContain('已经封存')
  })

  it('provides Chinese labels for every structured failure kind', () => {
    expect(failureKindLabel('authentication')).toBe('包服务身份验证失败')
    expect(failureKindLabel('network')).toBe('网络或证书连接失败')
    expect(failureKindLabel('runtime')).toBe('运行环境不兼容')
    expect(failureKindLabel('filesystem')).toBe('文件系统操作失败')
    expect(failureKindLabel('lockfile')).toBe('锁文件不匹配')
    expect(failureKindLabel('timeout')).toBe('安装超时')
    expect(failureKindLabel('cancelled')).toBe('安装已取消')
    expect(failureKindLabel('unknown')).toBe('原因尚未确定')
  })

  it('explains recognized install error codes in Chinese without guessing unknown codes', () => {
    expect(failureCodeExplanation('ECONNRESET')).toBe('网络连接被重置')
    expect(failureCodeExplanation('ENOSPC')).toBe('磁盘空间不足')
    expect(failureCodeExplanation('EACCES')).toBe('系统拒绝访问文件或目录')
    expect(failureCodeExplanation('NOT_A_RECOGNIZED_CODE')).toContain('暂未提供')
    expect(failureCodeExplanation(undefined)).toBeUndefined()
    expect(failureErrorTypeLabel('TypeError')).toBe('类型错误')
    expect(failureErrorTypeLabel('UnrecognizedRuntimeThing')).toContain('系统错误')
    expect(failureSummaryText('依赖安装失败，原因尚未确定')).toBe('依赖安装失败，原因尚未确定')
    expect(failureSummaryText('arbitrary English diagnostic')).toContain('无法自动翻译')
  })

  it('does not promise retention or retry when neither backend flag is true', () => {
    const result = failureGuidance({
      kind: 'unknown',
      summary: '依赖安装失败，原因尚未确定',
      hint: '查看日志',
    }, false, false)
    expect(result.retention).toContain('无法确认')
    expect(result.nextStep).toContain('无法确认')
  })
})
