import type { InstallFailure } from './model.js'

export interface FailureGuidance {
  happened: string
  nextStep: string
  retention: string
}

/**
 * Keep the explanation, action and retention status separate.
 * Causes come only from the backend classifier; ordinary error text is never parsed here.
 */
export function failureGuidance(
  failure: InstallFailure | undefined,
  salvageable: boolean | undefined,
  canRetryVerification: boolean | undefined,
  hasSealedCandidate: boolean | undefined = false,
): FailureGuidance {
  const happened = (failure ? failureSummaryText(failure.summary) : undefined)
    ?? (salvageable
      ? '候选版本已生成部分改动，但后续步骤未完成。'
      : canRetryVerification
        ? '候选版本已封存，但验收未能完成。'
        : '系统在当前阶段遇到了错误，候选版本未能完成该步骤。')

  let nextStep: string
  if (failure?.kind === 'lockfile') {
    nextStep = failure.hint
  } else if (canRetryVerification && failure) {
    nextStep = failure.hint
  } else if (salvageable) {
    nextStep = '候选副本中已有改动，可以先验收已写入的内容，再根据验收结果决定是否采用。'
  } else if (canRetryVerification) {
    nextStep = failure?.hint
      ?? '修复已识别的环境或配置问题后，可以重新验收，不需要重新生成代码。'
  } else {
    nextStep = failure
      ? '目前无法确认原候选是否具备重新验收条件。请展开技术日志确认原因，修复问题后再开始新的比较。'
      : '目前无法确定具体原因。请展开技术日志查看信息，检查项目环境后再重试。'
  }

  // These are facts already established by run-view's ownership, directory,
  // sealed-tree and patch checks. Do not infer retention from error messages.
  const retention = salvageable
    ? '候选副本中已经写入的改动仍然保留，可以继续验收。'
    : hasSealedCandidate
      ? canRetryVerification
        ? '已经封存的代码和验收依据仍然保留，可以重新验收。'
        : '已经封存的候选文件和补丁记录仍然保留，但当前条件不允许重新验收。'
      : '目前无法确认是否存在可继续验收的候选文件；请查看详细技术日志。'

  return { happened, nextStep, retention }
}


/** Human-readable, localized labels for backend-classified installation failure kinds. */
export function failureKindLabel(kind: InstallFailure['kind'] | undefined): string {
  switch (kind) {
    case 'authentication': return '包服务身份验证失败'
    case 'network': return '网络或证书连接失败'
    case 'runtime': return '运行环境不兼容'
    case 'filesystem': return '文件系统操作失败'
    case 'lockfile': return '锁文件不匹配'
    case 'timeout': return '安装超时'
    case 'cancelled': return '安装已取消'
    case 'unknown': return '原因尚未确定'
    default: return '未提供'
  }
}


/** Chinese explanations for the finite set of backend-recognized install codes. */
export function failureCodeExplanation(code: string | undefined): string | undefined {
  if (!code) return undefined
  const exact: Record<string, string> = {
    E401: '包服务拒绝访问（身份验证失败）',
    E403: '包服务拒绝访问（没有访问权限）',
    ENEEDAUTH: '包服务要求先登录',
    EOTP: '包服务要求额外身份验证',
    ERR_PNPM_FETCH_401: '包服务拒绝访问（身份验证失败）',
    ERR_PNPM_FETCH_403: '包服务拒绝访问（没有访问权限）',
    YN0041: '包服务拒绝访问（身份验证失败）',
    YN0033: '包服务要求额外身份验证',
    ECONNRESET: '网络连接被重置',
    ECONNREFUSED: '网络连接被拒绝',
    ECONNABORTED: '网络连接被中止',
    ETIMEDOUT: '网络连接超时',
    EAI_AGAIN: '域名解析暂时失败',
    ENOTFOUND: '找不到目标域名',
    ENETUNREACH: '网络不可达',
    EHOSTUNREACH: '目标主机不可达',
    ERR_SOCKET_TIMEOUT: '网络套接字连接超时',
    CERT_HAS_EXPIRED: '服务器证书已过期',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE: '无法验证服务器证书',
    SELF_SIGNED_CERT_IN_CHAIN: '证书链中包含自签名证书',
    DEPTH_ZERO_SELF_SIGNED_CERT: '服务器使用自签名证书',
    ERR_TLS_CERT_ALTNAME_INVALID: '服务器证书名称与访问地址不匹配',
    UNABLE_TO_GET_ISSUER_CERT_LOCALLY: '本机无法取得证书颁发机构证书',
    EBADENGINE: '依赖要求的运行环境版本不兼容',
    EBADPLATFORM: '依赖不支持当前操作系统或平台',
    ERR_PNPM_UNSUPPORTED_ENGINE: '依赖要求的运行环境版本不兼容',
    WIN32_ACCESS_DENIED: 'Windows 宿主无法授予工作副本写入权限',
    EACCES: '系统拒绝访问文件或目录',
    EPERM: '系统不允许执行文件操作',
    EROFS: '目标文件系统为只读状态',
    EBUSY: '文件或目录正被其他进程占用',
    ENOSPC: '磁盘空间不足',
    EDQUOT: '磁盘配额不足',
    EMFILE: '当前进程打开的文件数量已达上限',
    ENFILE: '系统打开的文件数量已达上限',
    ENOENT: '找不到指定文件或目录',
    ERR_PNPM_OUTDATED_LOCKFILE: '锁文件与依赖定义不一致',
    ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE: '锁文件与依赖定义不一致',
    ERR_PNPM_LOCKFILE_CONFIG_MISMATCH: '锁文件配置与当前项目不一致',
    ERR_PNPM_NO_LOCKFILE: '缺少所需的锁文件',
    ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY: '锁文件缺少依赖记录',
    YN0028: '锁文件需要更新，当前冻结安装不允许修改锁文件',
  }
  return exact[code] ?? '暂未提供此错误代码的中文释义；请结合技术日志确认。'
}


/** Return a Chinese-safe summary; unknown persisted diagnostics stay in the separate raw log. */
export function failureSummaryText(summary: string | undefined): string {
  const known = new Set([
    '依赖安装已停止',
    '依赖安装超过时间上限',
    '包服务拒绝访问',
    '包服务连接或证书检查失败',
    '依赖要求的运行环境不满足',
    'Windows 宿主无法向工作副本授予写入权限',
    '安装时的文件系统操作失败',
    '锁文件与依赖定义不一致',
    '依赖安装失败，原因尚未确定',
  ])
  return summary && known.has(summary) ? summary : '无法自动翻译此错误；请查看下方原始技术日志。'
}

/** Do not expose arbitrary runtime error names as if they were localized explanations. */
export function failureErrorTypeLabel(name: string | undefined): string {
  const labels: Record<string, string> = {
    Error: '系统错误',
    TypeError: '类型错误',
    RangeError: '数值范围错误',
    AbortError: '操作已中止',
    TimeoutError: '操作超时',
  }
  return name ? labels[name] ?? '系统错误（具体类型见技术日志）' : '未提供'
}
