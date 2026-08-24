// ============================================================
// Flexmodel SDK — GraphQLNamespace
//
// GraphQL query execution.
// Maps to backend OpenGraphQLResource / GraphQLResource:
//   POST /open/{projectId}/graphql          (open client)
//   POST /api/projects/{projectId}/graphql   (admin client)
// ============================================================

import type {HttpTransport} from './http.js'
import type {ProjectBasePathBuilder} from './model-handle.js'

/** GraphQL 请求体 */
export interface GraphQLRequest {
    operationName?: string
    query: string
    variables?: Record<string, unknown>
}

/** GraphQL 执行结果 */
export interface GraphQLResult<T = unknown> {
    data?: T
    errors?: Array<{ message: string; [key: string]: unknown }>

    [key: string]: unknown
}

export class GraphQLNamespace {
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
            throw new Error('projectId is required for GraphQL operations. Set it via FlexmodelClient({ projectId }) or .project(id).')
        }
        return pid
    }

    /**
     * 执行 GraphQL 查询。
     *
     * @example
     * const result = await client.graphql(`{ Student { id name } }`)
     * const result = await client.project('demo').graphql(`{ Student { id name } }`)
     */
    async execute<T = unknown>(query: string, variables?: Record<string, unknown>, operationName?: string): Promise<GraphQLResult<T>> {
        const pid = this.resolveProjectId()
        const path = `${this.projectBasePath(pid)}/graphql`
        const body: GraphQLRequest = {query, variables, operationName}
        return this.http.request<GraphQLResult<T>>('POST', path, {body})
    }
}
