// ============================================================
// Flexmodel SDK — FlexmodelClient (Open) + FlexmodelAdminClient (Admin)
//
// Two client classes sharing HttpTransport + DataNamespace internals:
// - FlexmodelClient:      open API (terminal users, IdP/open-scope key)
// - FlexmodelAdminClient: admin API (management tools, JWT/admin-scope key)
// ============================================================

import { HttpTransport } from './http.js'
import { DataNamespace } from './data-namespace.js'
import {ModelHandle, type ProjectBasePathBuilder} from './model-handle.js'
import {FunctionsNamespace} from './functions-namespace.js'
import {StorageNamespace, type FileItem} from './storage-namespace.js'
import {GraphQLNamespace, type GraphQLResult} from './graphql-namespace.js'
import {FlowNamespace, OpenFlowNamespace} from './flow-namespace.js'
import {
    ProjectsNamespace, UsersNamespace, ApiKeysNamespace, AdminFunctionsNamespace, BucketsNamespace,
    BranchesNamespace,
    type Project, type User, type ApiKey, type CreateApiKeyRequest, type CreateProjectRequest,
    type Bucket,
} from './admin-namespaces.js'
import type { FlexmodelClientOptions } from './types.js'

type SchemaMap = Record<string, Record<string, unknown>>

/** Open client 的 project-scoped 视图：选定项目后暴露的命名空间集合（不含全局管理命名空间） */
export interface OpenProjectScoped<TSchema extends SchemaMap = SchemaMap> {
    readonly data: DataNamespace<TSchema> & { [K in keyof TSchema]: ModelHandle<TSchema[K]> }
    readonly functions: FunctionsNamespace
    readonly storage: StorageNamespace
    readonly graphql: GraphQLNamespace
    readonly flow: OpenFlowNamespace
}

/** Admin client 的 project-scoped 视图：选定项目后暴露的命名空间集合（不含 projects/users/apiKeys） */
export interface AdminProjectScoped<TSchema extends SchemaMap = SchemaMap> {
    readonly data: DataNamespace<TSchema> & { [K in keyof TSchema]: ModelHandle<TSchema[K]> }
    readonly functions: AdminFunctionsNamespace
    readonly storage: StorageNamespace
    readonly graphql: GraphQLNamespace
    readonly buckets: BucketsNamespace
    readonly flow: FlowNamespace
    readonly branches: BranchesNamespace
}

/** configure() 的配置选项，扩展 FlexmodelClientOptions 增加 authToken */
export interface ConfigureOptions extends FlexmodelClientOptions {
  /** 认证令牌（优先级高于 apiKey），传入 undefined 清除 */
  authToken?: string
}

/** Admin client 配置选项 */
export interface AdminClientOptions {
    baseURL?: string
    apiKey?: string
    authToken?: string
    projectId?: string
}

// ---- Path builders ----

/** Open client: /api/open/{projectId}（path 和 subdomain 模式统一） */
const openPathBuilder: ProjectBasePathBuilder = (pid) => `/api/open/${pid}`
/** Admin client: /api/projects/{projectId} */
const adminPathBuilder: ProjectBasePathBuilder = (pid) => `/api/projects/${pid}`

// ============================================================
// FlexmodelClient — Open API (terminal users)
// ============================================================

/**
 * Flexmodel SDK 客户端（Open API）。
 *
 * 面向终端用户：前端应用、边缘函数。
 * 认证方式：open scope API Key 或 IdP Bearer token。
 * 路径前缀：/api/open/{projectId}/...
 *
 * @example
 * const client = new FlexmodelClient({
 *   apiKey: 'fm_ak_open_xxxxx',
 *   projectId: 'demo',
 * })
 *
 * const { list, total } = await client.data.from('Student').findMany({
 *   where: { age: { _eq: 18 } },
 *   page: 1,
 *   size: 20,
 * })
 *
 * const result = await client.functions.invoke('myFn', { key: 'value' })
 */
export class FlexmodelClient<
  TSchema extends SchemaMap = SchemaMap,
> {
  private readonly http: HttpTransport
  private defaultProjectId?: string
    private readonly projectBasePath: ProjectBasePathBuilder
  private readonly namespace: DataNamespace<TSchema>
    private readonly functionsNs: FunctionsNamespace
    private readonly storageNs: StorageNamespace
    private readonly graphqlNs: GraphQLNamespace

  /**
   * 数据操作命名空间。
   * 通过 Proxy 支持属性访问模型名：client.data.Student
   */
  readonly data: DataNamespace<TSchema> & { [K in keyof TSchema]: ModelHandle<TSchema[K]> }

    /** 边缘函数命名空间 */
    readonly functions: FunctionsNamespace

    /** 对象存储命名空间 */
    readonly storage: StorageNamespace

    /** GraphQL 命名空间 */
    readonly graphql: GraphQLNamespace

    /** 服务编排命名空间（运行态：实例查询/执行，不含设计态接口） */
    readonly flow: OpenFlowNamespace

  constructor(options: FlexmodelClientOptions = {}) {
      const baseURL = options.baseURL ?? this.getDefaultBaseURL()
      this.http = new HttpTransport(baseURL, options.apiKey)
      this.defaultProjectId = options.projectId
      this.projectBasePath = openPathBuilder

      this.namespace = new DataNamespace<TSchema>(this.http, this.projectBasePath, this.defaultProjectId)
    this.data = this.namespace.asProxy()
      this.functionsNs = new FunctionsNamespace(this.http, this.projectBasePath, this.defaultProjectId)
      this.storageNs = new StorageNamespace(this.http, this.projectBasePath, this.defaultProjectId)
      this.graphqlNs = new GraphQLNamespace(this.http, this.projectBasePath, this.defaultProjectId)
      this.functions = this.functionsNs
      this.storage = this.storageNs
      this.graphql = this.graphqlNs
      this.flow = new OpenFlowNamespace(this.http, this.projectBasePath, this.defaultProjectId)
  }

    /**
     * 选定项目，返回 project-scoped 视图。视图中的所有命名空间绑定到指定 projectId，
     * 不影响本实例的默认 projectId。
     *
     * @example
     * const demo = client.project('demo')
     * await demo.data.Student.findMany()
     * await demo.flow.execution.start({ flowModuleId: 'fm_001' })
     */
    project(projectId: string): OpenProjectScoped<TSchema> {
        return {
            data: new DataNamespace<TSchema>(this.http, this.projectBasePath, projectId).asProxy(),
            functions: new FunctionsNamespace(this.http, this.projectBasePath, projectId),
            storage: new StorageNamespace(this.http, this.projectBasePath, projectId),
            graphql: new GraphQLNamespace(this.http, this.projectBasePath, projectId),
            flow: new OpenFlowNamespace(this.http, this.projectBasePath, projectId),
        }
    }

  /**
   * 创建带类型约束的客户端实例。
   */
  schema<T extends SchemaMap>(): FlexmodelClient<T> {
    return this as unknown as FlexmodelClient<T>
  }

  /** 设置当前请求的认证令牌（优先级高于构造函数中的 apiKey）。 */
  setAuthToken(token?: string): void {
    this.http.setAuthToken(token)
  }

  /** 设置当前链路追踪 ID，设置后 outgoing 请求自动注入 W3C traceparent 头。 */
  setTraceId(traceId?: string): void {
    this.http.setTraceId(traceId)
  }

    /** 更新 API 基础地址（运行时可变）。 */
  setBaseURL(baseURL: string): void {
    this.http.setBaseURL(baseURL)
  }

    /** 更新 API Key（运行时可变）。 */
  setApiKey(apiKey?: string): void {
    this.http.setApiKey(apiKey)
  }

  /**
   * 设置默认 projectId（运行时可变）。
   * 更新所有命名空间的默认 projectId。
   */
  setProjectId(projectId?: string): void {
      this.defaultProjectId = projectId
      this.namespace.updateDefaultProjectId(projectId)
      this.functionsNs.updateDefaultProjectId(projectId)
      this.storageNs.updateDefaultProjectId(projectId)
      this.graphqlNs.updateDefaultProjectId(projectId)
      this.flow.updateDefaultProjectId(projectId)
  }

    /** 浏览器环境下默认同源，Node/Deno 需显式提供 baseURL */
    private getDefaultBaseURL(): string {
        if (typeof globalThis !== 'undefined' && 'location' in globalThis) {
            return (globalThis as { location: { origin: string } }).location.origin
        }
        return ''
    }
}

// ============================================================
// FlexmodelAdminClient — Admin API (management tools)
// ============================================================

/**
 * Flexmodel SDK 管理客户端（Admin API）。
 *
 * 面向管理工具：后端脚本、CI/CD、管理后台。
 * 认证方式：系统 JWT 或 admin scope API Key。
 * 路径前缀：/api/projects/{projectId}/...、/api/users、/api/api-keys
 *
 * @example
 * const admin = new FlexmodelAdminClient({
 *   apiKey: 'fm_ak_admin_xxxxx',
 * })
 *
 * const projects = await admin.projects.list()
 * await admin.functions.deploy('demo', 'myFn', { 'index.ts': '...' })
 * const students = await admin.data.from('Student').findMany()
 */
export class FlexmodelAdminClient<
    TSchema extends SchemaMap = SchemaMap,
> {
    private readonly http: HttpTransport
    private defaultProjectId?: string
    private readonly namespace: DataNamespace<TSchema>

    /** 数据操作命名空间（admin 路径） */
    readonly data: DataNamespace<TSchema> & { [K in keyof TSchema]: ModelHandle<TSchema[K]> }

    /** 项目管理命名空间 */
    readonly projects: ProjectsNamespace

    /** 用户管理命名空间 */
    readonly users: UsersNamespace

    /** API Key 管理命名空间 */
    readonly apiKeys: ApiKeysNamespace

    /** 函数管理命名空间（deploy/delete/list） */
    readonly functions: AdminFunctionsNamespace

    /** 对象存储命名空间（对象级操作，admin 路径） */
    readonly storage: StorageNamespace

    /** GraphQL 命名空间（admin 路径） */
    readonly graphql: GraphQLNamespace

    /** Bucket 管理命名空间（admin 路径） */
    readonly buckets: BucketsNamespace

    /** 分支管理命名空间（admin 路径） */
    readonly branches: BranchesNamespace

    /** 服务编排命名空间（流程定义/实例/执行） */
    readonly flow: FlowNamespace

    constructor(options: AdminClientOptions = {}) {
        const baseURL = options.baseURL ?? this.getDefaultBaseURL()
        this.http = new HttpTransport(baseURL, options.apiKey)
        if (options.authToken) this.http.setAuthToken(options.authToken)
        this.defaultProjectId = options.projectId

        this.namespace = new DataNamespace<TSchema>(this.http, adminPathBuilder, this.defaultProjectId)
        this.data = this.namespace.asProxy()
        this.projects = new ProjectsNamespace(this.http)
        this.users = new UsersNamespace(this.http)
        this.apiKeys = new ApiKeysNamespace(this.http)
        this.functions = new AdminFunctionsNamespace(this.http, adminPathBuilder, this.defaultProjectId)
        this.storage = new StorageNamespace(this.http, adminPathBuilder, this.defaultProjectId)
        this.graphql = new GraphQLNamespace(this.http, adminPathBuilder, this.defaultProjectId)
        this.buckets = new BucketsNamespace(this.http, adminPathBuilder, this.defaultProjectId)
        this.branches = new BranchesNamespace(this.http, adminPathBuilder, this.defaultProjectId)
        this.flow = new FlowNamespace(this.http, adminPathBuilder, this.defaultProjectId)
    }

    /**
     * 选定项目，返回 project-scoped 视图。视图中的所有命名空间绑定到指定 projectId，
     * 不影响本实例的默认 projectId。不含 projects/users/apiKeys 等全局管理命名空间。
     *
     * @example
     * const demo = admin.project('demo')
     * await demo.functions.deploy('myFn', { 'index.ts': '...' })
     * await demo.flow.definitions.deploy('fm_001')
     * await demo.buckets.create({ name: 'my-bucket' })
     * await demo.branches.create({ name: 'dev', sourceBranch: 'main' })
     */
    project(projectId: string): AdminProjectScoped<TSchema> {
        return {
            data: new DataNamespace<TSchema>(this.http, adminPathBuilder, projectId).asProxy(),
            functions: new AdminFunctionsNamespace(this.http, adminPathBuilder, projectId),
            storage: new StorageNamespace(this.http, adminPathBuilder, projectId),
            graphql: new GraphQLNamespace(this.http, adminPathBuilder, projectId),
            buckets: new BucketsNamespace(this.http, adminPathBuilder, projectId),
            branches: new BranchesNamespace(this.http, adminPathBuilder, projectId),
            flow: new FlowNamespace(this.http, adminPathBuilder, projectId),
        }
    }

    /** 创建带类型约束的客户端实例。 */
    schema<T extends SchemaMap>(): FlexmodelAdminClient<T> {
        return this as unknown as FlexmodelAdminClient<T>
    }

  /** 设置认证令牌。 */
  setAuthToken(token?: string): void {
    this.http.setAuthToken(token)
  }

  /** 设置当前链路追踪 ID，设置后 outgoing 请求自动注入 W3C traceparent 头。 */
  setTraceId(traceId?: string): void {
    this.http.setTraceId(traceId)
  }

    /** 更新 API 基础地址。 */
    setBaseURL(baseURL: string): void {
        this.http.setBaseURL(baseURL)
    }

    /** 更新 API Key。 */
    setApiKey(apiKey?: string): void {
        this.http.setApiKey(apiKey)
    }

    /** 设置默认 projectId。 */
  setProjectId(projectId?: string): void {
    this.defaultProjectId = projectId
    this.namespace.updateDefaultProjectId(projectId)
        this.functions.updateDefaultProjectId(projectId)
        this.storage.updateDefaultProjectId(projectId)
        this.graphql.updateDefaultProjectId(projectId)
        this.flow.updateDefaultProjectId(projectId)
        this.buckets.updateDefaultProjectId(projectId)
        this.branches.updateDefaultProjectId(projectId)
  }

  private getDefaultBaseURL(): string {
    if (typeof globalThis !== 'undefined' && 'location' in globalThis) {
      return (globalThis as { location: { origin: string } }).location.origin
    }
    return ''
  }
}

// ============================================================
// 预初始化单例
// ============================================================

function getEnvBaseURL(): string {
  const g = globalThis as Record<string, any>
  // Deno
  if (typeof g.Deno !== 'undefined' && g.Deno?.env) {
    const host = g.Deno.env.get('FLEXMODEL_JAVA_HOST') ?? 'localhost'
    const port = g.Deno.env.get('FLEXMODEL_JAVA_PORT') ?? '8080'
    return `http://${host}:${port}`
  }
  // Node.js
  if (typeof g.process !== 'undefined' && g.process?.env) {
    const host = g.process.env['FLEXMODEL_JAVA_HOST'] ?? 'localhost'
    const port = g.process.env['FLEXMODEL_JAVA_PORT'] ?? '8080'
    return `http://${host}:${port}`
  }
  // 浏览器 — 同源
  return ''
}

/** Open API 单例（终端用户主场景） */
export const flexmodelClient = new FlexmodelClient({
  baseURL: getEnvBaseURL(),
})

/** Admin API 单例 */
export const adminClient = new FlexmodelAdminClient({
    baseURL: getEnvBaseURL(),
})

/**
 * 配置 open API 单例的便捷函数。
 *
 * @example
 * import { data, configure } from '@flexmodel/sdk'
 * configure({ baseURL: 'https://api.example.com', apiKey: 'fm_ak_open_xxx', projectId: 'demo' })
 * const students = await data.Student.findMany()
 */
export function configure(options: ConfigureOptions = {}): void {
  if (options.baseURL !== undefined) {
    flexmodelClient.setBaseURL(options.baseURL)
  }
  if (options.apiKey !== undefined) {
    flexmodelClient.setApiKey(options.apiKey)
  }
  if (options.authToken !== undefined) {
    flexmodelClient.setAuthToken(options.authToken)
  }
  if (options.projectId !== undefined) {
    flexmodelClient.setProjectId(options.projectId)
  }
}

/**
 * 配置 admin API 单例的便捷函数。
 *
 * @example
 * import { adminClient, configureAdmin } from '@flexmodel/sdk'
 * configureAdmin({ baseURL: 'https://api.example.com', apiKey: 'fm_ak_admin_xxx' })
 * const projects = await adminClient.projects.list()
 */
export function configureAdmin(options: AdminClientOptions = {}): void {
    if (options.baseURL !== undefined) {
        adminClient.setBaseURL(options.baseURL)
    }
    if (options.apiKey !== undefined) {
        adminClient.setApiKey(options.apiKey)
    }
    if (options.authToken !== undefined) {
        adminClient.setAuthToken(options.authToken)
    }
    if (options.projectId !== undefined) {
        adminClient.setProjectId(options.projectId)
    }
}

/**
 * 数据操作命名空间的便捷导出（open API 单例）。
 *
 * @example
 * import { data } from '@flexmodel/sdk'
 * const students = await data.Student.findMany()
 */
export const data = flexmodelClient.data
