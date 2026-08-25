// ============================================================
// Flexmodel SDK — Admin Namespaces
//
// Thin namespaces for admin API operations (project/user/apikey/bucket/flow management).
// Only available on FlexmodelAdminClient.
//
// project 级命名空间（functions/buckets）的 projectId 通过构造函数或客户端
// .project(id) 绑定，方法签名不含 projectId 参数。
// ============================================================

import type {HttpTransport} from './http.js'
import type {ProjectBasePathBuilder} from './model-handle.js'
import type {PageDTO} from './types.js'

// ---- Types ----

export interface Project {
    id: string
    name: string
    databaseName?: string

    [key: string]: unknown
}

export interface CreateProjectRequest {
    name: string

    [key: string]: unknown
}

export interface User {
    id: string
    username?: string

    [key: string]: unknown
}

export interface ApiKey {
    id: string
    name: string
    keyPrefix: string
    scope: 'admin' | 'open'
    projectIds?: string
    readOnly: boolean
    expiresAt?: string | null
    lastUsedAt?: string | null
    createdAt?: string
    key?: string | null
}

export interface CreateApiKeyRequest {
    name: string
    scope?: string
    projectIds?: string
    readOnly?: boolean
}

export interface AdminFunction {
    id: string
    name: string

    [key: string]: unknown
}

export interface DeployFunctionRequest {
    sourceFiles: Record<string, string>

    [key: string]: unknown
}

/** 边缘函数列表查询选项 */
export interface ListFunctionsOptions {
    /** 按名称过滤 */
    name?: string
    /** 页码（默认 1） */
    page?: number
    /** 每页大小（默认 20） */
    size?: number
}

/** 存储 Bucket */
export interface Bucket {
    id?: string
    name: string
    description?: string
    /** 访问可见性 */
    visibility?: string
    /** 单文件大小限制(字节) */
    maxFileSize?: number
    ownerType?: string
    ownerId?: string
    createdAt?: string
    updatedAt?: string

    [key: string]: unknown
}

// ---- Branches ----

/** 项目分支 */
export interface Branch {
    id: string
    projectId?: string
    name: string
    databaseName?: string
    sourceBranch?: string
    description?: string
    createdBy?: string
    createdAt?: string

    [key: string]: unknown
}

/** 创建分支请求 */
export interface CreateBranchRequest {
    /** 分支名称 */
    name: string
    /** 来源分支（默认 main） */
    sourceBranch?: string
    /** 分支描述 */
    description?: string
}

/** 合并分支冲突策略 */
export type BranchConflictStrategy = 'OVERWRITE' | 'SKIP'

/** 合并分支请求 */
export interface MergeBranchRequest {
    /** 源分支名称（要合并的分支） */
    sourceBranch: string
    /** 目标分支名称（合并到的分支，默认 main） */
    targetBranch?: string
    /** 冲突策略 */
    conflictStrategy?: BranchConflictStrategy
}

// ---- ProjectsNamespace ----

export class ProjectsNamespace {
    private readonly http: HttpTransport

    constructor(http: HttpTransport) {
        this.http = http
    }

    async list(): Promise<Project[]> {
        return this.http.request<Project[]>('GET', '/api/projects')
    }

    async create(data: CreateProjectRequest): Promise<Project> {
        return this.http.request<Project>('POST', '/api/projects', {body: data})
    }

    async get(id: string): Promise<Project> {
        return this.http.request<Project>('GET', `/api/projects/${id}`)
    }

    async update(id: string, data: Partial<Project>): Promise<Project> {
        return this.http.request<Project>('PUT', `/api/projects/${id}`, {body: data})
    }

    async delete(id: string): Promise<void> {
        await this.http.request<void>('DELETE', `/api/projects/${id}`)
    }
}

// ---- UsersNamespace ----

export class UsersNamespace {
    private readonly http: HttpTransport

    constructor(http: HttpTransport) {
        this.http = http
    }

    async list(): Promise<User[]> {
        return this.http.request<User[]>('GET', '/api/users')
    }

    async create(data: Record<string, unknown>): Promise<User> {
        return this.http.request<User>('POST', '/api/users', {body: data})
    }

    async delete(id: string): Promise<void> {
        await this.http.request<void>('DELETE', `/api/users/${id}`)
    }
}

// ---- ApiKeysNamespace ----

export class ApiKeysNamespace {
    private readonly http: HttpTransport

    constructor(http: HttpTransport) {
        this.http = http
    }

    async list(): Promise<ApiKey[]> {
        return this.http.request<ApiKey[]>('GET', '/api/api-keys')
    }

    async create(data: CreateApiKeyRequest): Promise<ApiKey> {
        return this.http.request<ApiKey>('POST', '/api/api-keys', {body: data})
    }

    async regenerate(id: string): Promise<ApiKey> {
        return this.http.request<ApiKey>('POST', `/api/api-keys/${id}/regenerate`)
    }

    async delete(id: string): Promise<void> {
        await this.http.request<void>('DELETE', `/api/api-keys/${id}`)
    }
}

// ---- AdminFunctionsNamespace ----

/**
 * 边缘函数管理（admin 路径）。
 * 对应后端 FunctionResource：
 *   GET    /projects/{projectId}/functions
 *   GET    /projects/{projectId}/functions/{name}
 *   DELETE /projects/{projectId}/functions/{name}
 *   POST   /projects/{projectId}/functions/{name}/deploy
 *   POST   /projects/{projectId}/functions/{name}/invoke
 */
export class AdminFunctionsNamespace {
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
            throw new Error('projectId is required for function operations. Set it via FlexmodelAdminClient({ projectId }) or .project(id).')
        }
        return pid
    }

    private functionsPath(): string {
        return `${this.projectBasePath(this.resolveProjectId())}/functions`
    }

    async list(options: ListFunctionsOptions = {}): Promise<PageDTO<AdminFunction>> {
        const params: Record<string, string> = {page: String(options.page ?? 1), size: String(options.size ?? 20)}
        if (options.name) params['name'] = options.name
        return this.http.request<PageDTO<AdminFunction>>('GET', this.functionsPath(), {params})
    }

    async get(name: string): Promise<AdminFunction> {
        return this.http.request<AdminFunction>('GET', `${this.functionsPath()}/${name}`)
    }

    async deploy(name: string, sourceFiles: Record<string, string>): Promise<AdminFunction> {
        return this.http.request<AdminFunction>('POST', `${this.functionsPath()}/${name}/deploy`, {
            body: {sourceFiles},
        })
    }

    async delete(name: string): Promise<void> {
        await this.http.request<void>('DELETE', `${this.functionsPath()}/${name}`)
    }

    /**
     * 调用边缘函数（admin 路径，直接转发到 Deno runtime）。
     *
     * @example
     * const result = await admin.functions.invoke('myFn', { key: 'value' })
     * const result = await admin.project('demo').functions.invoke('myFn', { key: 'value' })
     */
    async invoke<T = unknown>(name: string, input?: unknown): Promise<T> {
        return this.http.request<T>('POST', `${this.functionsPath()}/${name}/invoke`, {body: input})
    }
}

// ---- BucketsNamespace ----

/**
 * 存储 Bucket 管理（admin 路径）。
 * 对应后端 BucketResource 的 Bucket CRUD 部分：
 *   GET    /projects/{projectId}/buckets
 *   GET    /projects/{projectId}/buckets/{bucketName}
 *   POST   /projects/{projectId}/buckets
 *   PUT    /projects/{projectId}/buckets/{bucketName}
 *   DELETE /projects/{projectId}/buckets/{bucketName}
 *
 * 对象级别的上传/下载/列出/删除等操作由 StorageNamespace 提供。
 */
export class BucketsNamespace {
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
            throw new Error('projectId is required for bucket operations. Set it via FlexmodelAdminClient({ projectId }) or .project(id).')
        }
        return pid
    }

    private bucketsPath(): string {
        return `${this.projectBasePath(this.resolveProjectId())}/buckets`
    }

    /** 获取所有 Bucket */
    async list(): Promise<Bucket[]> {
        return this.http.request<Bucket[]>('GET', this.bucketsPath())
    }

    /** 获取单个 Bucket */
    async get(bucketName: string): Promise<Bucket> {
        return this.http.request<Bucket>('GET', `${this.bucketsPath()}/${bucketName}`)
    }

    /** 创建 Bucket */
    async create(bucket: Bucket): Promise<Bucket> {
        return this.http.request<Bucket>('POST', this.bucketsPath(), {body: bucket})
    }

    /** 更新 Bucket */
    async update(bucketName: string, bucket: Bucket): Promise<Bucket> {
        return this.http.request<Bucket>('PUT', `${this.bucketsPath()}/${bucketName}`, {body: bucket})
    }

    /** 删除 Bucket */
    async delete(bucketName: string, force = false): Promise<void> {
        await this.http.request<void>('DELETE', `${this.bucketsPath()}/${bucketName}`, {
            params: {force: String(force)},
        })
    }
}

// ---- BranchesNamespace ----

/**
 * 分支管理（admin 路径）。
 * 对应后端 BranchResource：
 *   GET    /projects/{projectId}/branches
 *   POST   /projects/{projectId}/branches
 *   DELETE /projects/{projectId}/branches/{branch}
 *   POST   /projects/{projectId}/branches/merge
 */
export class BranchesNamespace {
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
            throw new Error('projectId is required for branch operations. Set it via FlexmodelAdminClient({ projectId }) or .project(id).')
        }
        return pid
    }

    private branchesPath(): string {
        return `${this.projectBasePath(this.resolveProjectId())}/branches`
    }

    /** 获取项目分支列表 */
    async list(): Promise<Branch[]> {
        return this.http.request<Branch[]>('GET', this.branchesPath())
    }

    /** 创建分支 */
    async create(data: CreateBranchRequest): Promise<Branch> {
        return this.http.request<Branch>('POST', this.branchesPath(), {body: data})
    }

    /** 删除分支 */
    async delete(branch: string): Promise<void> {
        await this.http.request<void>('DELETE', `${this.branchesPath()}/${branch}`)
    }

    /** 合并分支（将源分支的模型结构和数据合并到目标分支） */
    async merge(data: MergeBranchRequest): Promise<void> {
        await this.http.request<void>('POST', `${this.branchesPath()}/merge`, {body: data})
    }
}
