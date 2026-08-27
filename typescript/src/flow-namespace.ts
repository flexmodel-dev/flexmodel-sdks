// ============================================================
// Flexmodel SDK — FlowNamespace (Admin) / OpenFlowNamespace (Open)
//
// 服务编排（流程）管理，对应后端 Resource：
//   FlowDefinitionResource  /{...}/flows           (admin 设计态)
//   FlowInstanceResource    /{...}/flows/instances
//   FlowExecutionResource   /{...}/flows/instances/...
//   OpenFlowResource        /open/{projectId}/flows  (open 运行态)
//
// projectId 通过构造函数或客户端 .project(id) 绑定，方法签名不含 projectId 参数。
// ============================================================

import type {HttpTransport} from './http.js'
import type {ProjectBasePathBuilder} from './model-handle.js'
import type {PageDTO} from './types.js'

// ---- Types ----

/** 流程模块（定义）摘要 */
export interface FlowModule {
    flowModuleId: string
    flowName?: string
    flowKey?: string
    /** 状态：1-草稿，2-设计，3-测试，4-已发布 */
    status?: number
    remark?: string
    createdBy?: string
    updatedBy?: string
    updatedAt?: string

    [key: string]: unknown
}

/** 流程模块详情（含流程模型 JSON） */
export interface FlowModuleDetail extends FlowModule {
    flowModel?: string
    tenant?: string
}

/** 流程实例 */
export interface FlowInstance {
    flowInstanceId: string
    flowModuleId?: string
    flowDeployId?: string
    /** 状态：1-运行中，2-已完成，3-已终止，4-已暂停 */
    status?: number
    parentFlowInstanceId?: string
    flowName?: string
    flowKey?: string
    initiator?: string
    createdAt?: string
    updatedAt?: string

    [key: string]: unknown
}

/** 通用结果（含错误码） */
export interface FlowResult {
    errCode?: number
    errMsg?: string
    projectId?: string

    [key: string]: unknown
}

export interface CreateFlowResult extends FlowResult {
    flowModuleId: string
}

export interface DeployFlowResult extends FlowResult {
    flowModuleId?: string
    flowDeployId?: string
}

export interface UpdateFlowResult extends FlowResult {
}

/** 节点执行结果 */
export interface NodeExecuteResult extends FlowResult {
    activeTaskInstance?: NodeInstance
    variables?: Record<string, unknown>
}

/** 运行时结果 */
export interface RuntimeResult extends FlowResult {
    flowInstanceId?: string
    /** 流程状态：1-运行中，2-已完成，3-已终止，4-已暂停 */
    status?: number
    nodeExecuteResults?: NodeExecuteResult[]
    extendProperties?: Record<string, unknown>
    /** 兼容旧版本：首个节点执行结果的活跃任务实例 */
    activeTaskInstance?: NodeInstance
    /** 兼容旧版本：首个节点执行结果的流程变量 */
    variables?: Record<string, unknown>
}

export interface StartProcessResult extends RuntimeResult {
    flowDeployId?: string
    flowModuleId?: string
}

export interface CommitTaskResult extends RuntimeResult {
}

export interface RollbackTaskResult extends RuntimeResult {
}

export interface TerminateResult extends RuntimeResult {
}

/** 流程元素实例 */
export interface ElementInstance {
    key?: string
    name?: string
    /** 元素状态：1-待处理，2-已完成，3-已跳过，4-已禁用 */
    status?: number
    nodeInstanceId?: string
    subFlowInstanceIdList?: string[]
    subElementInstanceList?: ElementInstance[]
    instanceDataId?: string
    properties?: Record<string, unknown>

    [key: string]: unknown
}

/** 流程节点实例 */
export interface NodeInstance extends ElementInstance {
    nodeInstanceId?: string
    /** 流程元素类型：1-用户任务，2-服务任务，3-网关，4-事件 */
    flowElementType?: number
    subNodeResultList?: RuntimeResult[]
    createdAt?: string
    updatedAt?: string
}

// ---- Request params ----

export interface CreateFlowRequest {
    flowKey: string
    flowName: string
    remark?: string
    createdBy?: string
    updatedBy?: string
}

export interface UpdateFlowRequest {
    flowKey?: string
    flowName?: string
    flowModel?: string
    remark?: string
    createdBy?: string
    updatedBy?: string
}

export interface DeployFlowRequest {
    flowModuleId?: string
    createdBy?: string
    updatedBy?: string
}

export interface StartProcessRequest {
    flowModuleId: string
    flowDeployId?: string
    variables?: Record<string, unknown>
    initiator?: string
}

export interface CommitTaskRequest {
    taskInstanceId?: string
    variables?: Record<string, unknown>
    callActivityFlowModuleId?: string
    extendProperties?: Record<string, unknown>
}

export interface RollbackTaskRequest {
    taskInstanceId?: string
    extendProperties?: Record<string, unknown>
}

export interface ListFlowsOptions {
    flowModuleId?: string
    flowKey?: string
    flowName?: string
    page?: number
    size?: number
}

export interface ListFlowInstancesOptions {
    flowInstanceId?: string
    flowModuleId?: string
    flowDeployId?: string
    status?: number
    initiator?: string
    page?: number
    size?: number
}

// ---- Shared base ----

abstract class FlowSubNamespace {
    protected readonly http: HttpTransport
    private readonly projectBasePath: ProjectBasePathBuilder
    protected defaultProjectId?: string

    constructor(http: HttpTransport, projectBasePath: ProjectBasePathBuilder, defaultProjectId?: string) {
        this.http = http
        this.projectBasePath = projectBasePath
        this.defaultProjectId = defaultProjectId
    }

    /** 更新默认 projectId */
    updateDefaultProjectId(projectId?: string): void {
        this.defaultProjectId = projectId
    }

    protected resolveProjectId(): string {
        const pid = this.defaultProjectId
        if (!pid) {
            throw new Error('projectId is required for flow operations. Set it via the client options or .project(id).')
        }
        return pid
    }

    protected flowsPath(): string {
        return `${this.projectBasePath(this.resolveProjectId())}/flows`
    }
}

// ---- FlowDefinitionsNamespace ----

/** 流程定义管理：增删改查与部署 */
export class FlowDefinitionsNamespace extends FlowSubNamespace {
    /** 获取流程列表 */
    async list(options: ListFlowsOptions = {}): Promise<PageDTO<FlowModule>> {
        const params: Record<string, string> = {page: String(options.page ?? 1), size: String(options.size ?? 20)}
        if (options.flowModuleId) params['flowModuleId'] = options.flowModuleId
        if (options.flowKey) params['flowKey'] = options.flowKey
        if (options.flowName) params['flowName'] = options.flowName
        return this.http.request<PageDTO<FlowModule>>('GET', this.flowsPath(), {params})
    }

    /** 获取流程模块详情 */
    async get(flowModuleId: string, flowDeployId?: string): Promise<FlowModuleDetail> {
        const params: Record<string, string> = {}
        if (flowDeployId) params['flowDeployId'] = flowDeployId
        return this.http.request<FlowModuleDetail>('GET', `${this.flowsPath()}/${flowModuleId}`, {params})
    }

    /** 创建流程 */
    async create(data: CreateFlowRequest): Promise<CreateFlowResult> {
        return this.http.request<CreateFlowResult>('POST', this.flowsPath(), {body: data})
    }

    /** 更新流程 */
    async update(flowModuleId: string, data: UpdateFlowRequest): Promise<UpdateFlowResult> {
        return this.http.request<UpdateFlowResult>('PUT', `${this.flowsPath()}/${flowModuleId}`, {body: data})
    }

    /** 删除流程 */
    async delete(flowModuleId: string): Promise<void> {
        await this.http.request<void>('DELETE', `${this.flowsPath()}/${flowModuleId}`)
    }

    /** 部署流程 */
    async deploy(flowModuleId: string, data: DeployFlowRequest = {}): Promise<DeployFlowResult> {
        const body = {flowModuleId, ...data}
        return this.http.request<DeployFlowResult>('POST', `${this.flowsPath()}/${flowModuleId}/deploy`, {body})
    }
}

// ---- FlowInstancesNamespace ----

/** 流程实例管理：查询与生命周期 */
export class FlowInstancesNamespace extends FlowSubNamespace {
    /** 获取流程实例列表 */
    async list(options: ListFlowInstancesOptions = {}): Promise<PageDTO<FlowInstance>> {
        const params: Record<string, string> = {page: String(options.page ?? 1), size: String(options.size ?? 20)}
        if (options.flowInstanceId) params['flowInstanceId'] = options.flowInstanceId
        if (options.flowModuleId) params['flowModuleId'] = options.flowModuleId
        if (options.flowDeployId) params['flowDeployId'] = options.flowDeployId
        if (options.status !== undefined) params['status'] = String(options.status)
        if (options.initiator) params['initiator'] = options.initiator
        return this.http.request<PageDTO<FlowInstance>>('GET', `${this.flowsPath()}/instances`, {params})
    }

    /** 获取流程实例详情 */
    async get(flowInstanceId: string): Promise<FlowInstance> {
        return this.http.request<FlowInstance>('GET', `${this.flowsPath()}/instances/${flowInstanceId}`)
    }

    /** 终止流程实例 */
    async terminate(flowInstanceId: string, effectiveForSubFlowInstance = true): Promise<TerminateResult> {
        return this.http.request<TerminateResult>(
            'POST',
            `${this.flowsPath()}/instances/${flowInstanceId}/terminate`,
            {params: {effectiveForSubFlowInstance: String(effectiveForSubFlowInstance)}},
        )
    }
}

// ---- FlowExecutionNamespace ----

/** 流程执行操作：启动、提交/回滚、历史查询 */
export class FlowExecutionNamespace extends FlowSubNamespace {
    /** 启动流程实例 */
    async start(data: StartProcessRequest): Promise<StartProcessResult> {
        return this.http.request<StartProcessResult>('POST', `${this.flowsPath()}/instances/start`, {body: data})
    }

    /** 提交任务 */
    async commit(flowInstanceId: string, data: CommitTaskRequest = {}): Promise<CommitTaskResult> {
        return this.http.request<CommitTaskResult>(
            'POST',
            `${this.flowsPath()}/instances/${flowInstanceId}/commit`,
            {body: data},
        )
    }

    /** 回滚任务 */
    async rollback(flowInstanceId: string, data: RollbackTaskRequest = {}): Promise<RollbackTaskResult> {
        return this.http.request<RollbackTaskResult>(
            'POST',
            `${this.flowsPath()}/instances/${flowInstanceId}/rollback`,
            {body: data},
        )
    }

    /** 获取流程实例历史用户任务列表 */
    async getHistoryUserTasks(flowInstanceId: string, effectiveForSubFlowInstance = true): Promise<NodeInstance[]> {
        return this.http.request<NodeInstance[]>(
            'GET',
            `${this.flowsPath()}/instances/${flowInstanceId}/user-tasks`,
            {params: {effectiveForSubFlowInstance: String(effectiveForSubFlowInstance)}},
        )
    }

    /** 获取流程实例历史元素列表 */
    async getHistoryElements(flowInstanceId: string): Promise<ElementInstance[]> {
        return this.http.request<ElementInstance[]>(
            'GET',
            `${this.flowsPath()}/instances/${flowInstanceId}/elements`,
        )
    }
}

// ---- FlowNamespace (aggregate, Admin) ----

/** 服务编排命名空间（Admin），聚合流程定义、实例与执行三个子命名空间。 */
export class FlowNamespace {
    /** 流程定义管理 */
    readonly definitions: FlowDefinitionsNamespace
    /** 流程实例管理 */
    readonly instances: FlowInstancesNamespace
    /** 流程执行操作 */
    readonly execution: FlowExecutionNamespace

    constructor(http: HttpTransport, projectBasePath: ProjectBasePathBuilder, defaultProjectId?: string) {
        this.definitions = new FlowDefinitionsNamespace(http, projectBasePath, defaultProjectId)
        this.instances = new FlowInstancesNamespace(http, projectBasePath, defaultProjectId)
        this.execution = new FlowExecutionNamespace(http, projectBasePath, defaultProjectId)
    }

    /** 更新默认 projectId（同步三个子命名空间） */
    updateDefaultProjectId(projectId?: string): void {
        this.definitions.updateDefaultProjectId(projectId)
        this.instances.updateDefaultProjectId(projectId)
        this.execution.updateDefaultProjectId(projectId)
    }
}

// ---- OpenFlowNamespace (Open API, runtime-only) ----

/**
 * 服务编排命名空间（Open API，运行态）。
 *
 * 面向终端用户：仅暴露流程实例查询与执行操作，不暴露设计态接口
 * （流程定义的增删改查与部署）。
 */
export class OpenFlowNamespace {
    /** 流程实例管理（查询/终止） */
    readonly instances: FlowInstancesNamespace
    /** 流程执行操作（启动/提交/回滚/历史查询） */
    readonly execution: FlowExecutionNamespace

    constructor(http: HttpTransport, projectBasePath: ProjectBasePathBuilder, defaultProjectId?: string) {
        this.instances = new FlowInstancesNamespace(http, projectBasePath, defaultProjectId)
        this.execution = new FlowExecutionNamespace(http, projectBasePath, defaultProjectId)
    }

    /** 更新默认 projectId（同步两个子命名空间） */
    updateDefaultProjectId(projectId?: string): void {
        this.instances.updateDefaultProjectId(projectId)
        this.execution.updateDefaultProjectId(projectId)
    }
}
