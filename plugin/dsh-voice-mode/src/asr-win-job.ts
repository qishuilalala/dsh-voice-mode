import { createRequire } from 'node:module'

// winnt.h，x64 和 ARM64 的 JOBOBJECT_EXTENDED_LIMIT_INFORMATION 布局相同。
// BasicLimitInformation 64 字节，IO_COUNTERS 48 字节，随后是 ProcessMemoryLimit。
const EXTENDED_LIMITS = 9
const PROCESS_MEMORY = 0x100
const COMMIT_LIMIT = 2n ** 31n

type NativeValue = bigint | number | null
type Kernel32 = {
  func(signature: string): (...args: (NativeValue | Buffer)[]) => NativeValue
}

/** 只约束当前识别进程。缺少平台包或系统不允许嵌套 Job 时，在加载模型前退出。 */
export function applyWindowsAsrCommitLimit(): void {
  try {
    const require = createRequire(import.meta.url)
    if (process.arch !== 'x64' && process.arch !== 'arm64') process.exit(1)
    const ffi = process.arch === 'x64' ? require('@koromix/koffi-win32-x64') : require('@koromix/koffi-win32-arm64')
    const kernel: Kernel32 = ffi.load('kernel32.dll')
    const create = kernel.func('void *CreateJobObjectW(void *, void *)')
    const set = kernel.func('int SetInformationJobObject(void *, int, void *, uint32_t)')
    const assign = kernel.func('int AssignProcessToJobObject(void *, void *)')
    const current = kernel.func('void *GetCurrentProcess()')
    const query = kernel.func('int QueryInformationJobObject(void *, int, void *, uint32_t, void *)')
    const close = kernel.func('int CloseHandle(void *)')

    const job = create(null, null)
    if (!job) process.exit(1)
    const info = Buffer.alloc(144)
    info.writeUInt32LE(PROCESS_MEMORY, 16)
    info.writeBigUInt64LE(COMMIT_LIMIT, 112)
    if (!set(job, EXTENDED_LIMITS, info, info.length) || !assign(job, current())) process.exit(1)
    // 未设 KILL_ON_JOB_CLOSE，关闭句柄后限制仍持续到进程退出。用 NULL 回读本进程的直接所属组。
    if (!close(job)) process.exit(1)
    info.fill(0)
    if (!query(null, EXTENDED_LIMITS, info, info.length, null)) process.exit(1)
    if (!(info.readUInt32LE(16) & PROCESS_MEMORY) || info.readBigUInt64LE(112) !== COMMIT_LIMIT) process.exit(1)
  } catch {
    process.exit(1)
  }
}
