// ============================================================
// Flexmodel SDK — FunctionsNamespace (Open API)
//
// Edge function invoke — calls the Java server (open API proxy),
// which forwards to the Deno Runtime internally.
//
// Maps to backend OpenFunctionResource:
//   POST /api/open/{projectId}/functions/{name}/invoke
// ============================================================

import type {HttpTransport} from './http.js'
import type {ProjectBasePathBuilder} from './model-handle.js'

export class FunctionsNamespace {
    private readonly http: HttpTransport
    private readonly projectBasePath: ProjectBasePathBuilder
    private defaultProjectId?: string

    constructor(http: HttpTransport, projectBasePath: ProjectBasePathBuilder, defaultProjectId?: string) {
        this.http = http
        this.projectBasePath = projectBasePath
        this.defaultProjectId = defaultProjectId
    }

    /** 更新默认 projectId */
    updateDefaultProjectId(projectId?: string): void {
        this.defaultProjectId = projectId
    }

    private resolveProjectId(): string {
        const pid = this.defaultProjectId
        if (!pid) {
            throw new Error('projectId is required for function operations. Set it via FlexmodelClient({ projectId }) or .project(id).')
        }
        return pid
    }

    /**
     * 调用边缘函数（通过 Java 服务端代理转发到 Deno runtime）。
     *
     * @example
     * const result = await client.functions.invoke('myFn', { key: 'value' })
     * const result = await client.project('demo').functions.invoke('myFn', { key: 'value' })
     */
    async invoke<T = unknown>(name: string, input?: unknown): Promise<T> {
        const pid = this.resolveProjectId()
        const path = `${this.projectBasePath(pid)}/functions/${name}/invoke`
        return this.http.request<T>('POST', path, {body: input})
    }
}
