// ============================================================
// Flexmodel SDK — Public API Entry Point
// ============================================================

// Clients
export {
    FlexmodelClient, FlexmodelAdminClient, flexmodelClient, adminClient, configure, configureAdmin, data
} from './client.js'
export type {ConfigureOptions, AdminClientOptions} from './client.js'

// Data layer
export { DataNamespace } from './data-namespace.js'
export {ModelHandle, type ProjectBasePathBuilder} from './model-handle.js'
export { FluentQueryBuilder } from './query-builder.js'
export {normalizeSorts, normalizeFields} from './model-handle.js'

// Open API namespaces
export {FunctionsNamespace} from './functions-namespace.js'
export {StorageNamespace, type FileItem} from './storage-namespace.js'
export {GraphQLNamespace, type GraphQLResult, type GraphQLRequest} from './graphql-namespace.js'

// Admin API namespaces
export {
    ProjectsNamespace, UsersNamespace, ApiKeysNamespace, AdminFunctionsNamespace,
    type Project, type User, type ApiKey, type CreateApiKeyRequest, type CreateProjectRequest,
} from './admin-namespaces.js'

// HTTP
export { HttpTransport } from './http.js'

// Errors
export { FlexmodelError, FlexmodelApiError, FlexmodelAuthError } from './errors.js'

// Types
export type {
  FlexmodelClientOptions,
  PageDTO,
  FilterNode,
  FieldFilter,
  SortItem,
  RequestOptions,
  SortInput,
  FieldSelection,
  FindManyOptions,
  FindOneOptions,
  CountOptions,
  CreateOptions,
  UpdateOptions,
  MergeOptions,
  CreateManyOptions,
  UpdateManyOptions,
  DeleteManyOptions,
} from './types.js'
export type { FilterFn } from './filter-builder.js'
export type { Schema, RelationToOne, RelationToMany } from './type-helpers.js'
