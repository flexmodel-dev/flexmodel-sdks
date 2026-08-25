# @flexmodel/sdk

Flexmodel TypeScript SDK — 面向终端用户（Open API）和管理后台（Admin API）的统一客户端，提供数据 CRUD、边缘函数调用、对象存储、GraphQL、
服务编排（流程运行态）以及项目管理能力。

## 架构概览

SDK 分为两个客户端，对应后端两套 API surface：

| 客户端                 | API surface | 路径前缀                    | 认证方式                                   | 用途                              |
|------------------------|-------------|-----------------------------|--------------------------------------------|-----------------------------------|
| `FlexmodelClient`      | Open API    | `/api/open/{projectId}`     | open scope API Key、IdP Bearer token、匿名 | 终端用户：前端应用、边缘函数      |
| `FlexmodelAdminClient` | Admin API   | `/api/projects/{projectId}` | admin scope API Key、系统 JWT              | 管理后台：项目管理、用户、API Key |

> 子域名路由模式下，Open client 路径不含 `/api/open/{projectId}` 前缀（projectId 从 Host 提取），详见 [路由模式](#路由模式)。

## 安装

```bash
npm install @flexmodel/sdk
# 或
yarn add @flexmodel/sdk
# 或
pnpm add @flexmodel/sdk
```

## 快速开始

### Open API（终端用户）

```typescript
import { FlexmodelClient } from '@flexmodel/sdk'

const client = new FlexmodelClient({
  apiKey: 'fm_ak_open_xxxxx',   // open scope API Key
  projectId: 'my-project',
})

// 数据查询
const { list, total } = await client.data.from('Student').findMany({
  where: { classId: { _eq: 1 }, age: { _gt: 15 } },
  orderBy: 'name',
  page: 1,
  size: 20,
})

// 调用边缘函数（直连 Deno Runtime）
const result = await client.functions.invoke('myFn', { key: 'value' })

// 上传文件
await client.storage.upload('my-bucket', 'photo.jpg', fileBlob)

// GraphQL 查询
const {data} = await client.graphql.execute(`{ Student { id name } }`)

// 启动流程实例（运行态，不含设计态接口）
const startResult = await client.flow.execution.start({flowModuleId: 'order_process'})
// 提交任务
await client.flow.execution.commit(startResult.flowInstanceId!, {variables: {approved: true}})
// 查询流程实例
const {list} = await client.flow.instances.list({status: 1})
```

### 选定项目 `.project(id)`

project 级命名空间（data/functions/storage/graphql/flow）可通过 `.project(id)` 选定项目，返回的视图绑定到指定
projectId，且不影响客户端实例的默认 projectId。适合在多项目场景下避免每次调用都传 projectId：

```typescript
const demo = client.project('demo')
await demo.data.Student.findMany()
await demo.functions.invoke('myFn', {})
await demo.storage.upload('bucket', 'a.txt', blob)
await demo.graphql.execute(`{ Student { id } }`)
await demo.flow.execution.start({flowModuleId: 'fm_001'})
```

> 未调用 `.project(id)` 时，使用构造函数 / `configure()` / `setProjectId()` 配置的默认 projectId。

### Admin API（管理后台）

```typescript
import { FlexmodelAdminClient } from '@flexmodel/sdk'

const admin = new FlexmodelAdminClient({
  apiKey: 'fm_ak_admin_xxxxx',   // admin scope API Key
  projectId: 'my-project',
})

// 管理操作
const projects = await admin.projects.list()
const users = await admin.users.list()
const apiKeys = await admin.apiKeys.list()

// 管理端数据 CRUD（admin 路径）
const students = await admin.data.from('Student').findMany()

// 部署边缘函数（使用构造时的默认 projectId）
await admin.functions.deploy('myFn', {
    'index.ts': 'export default async (req) => req.json()',
})

// Bucket 管理
await admin.buckets.create({name: 'my-bucket'})
const buckets = await admin.buckets.list()

// 分支管理（创建/列表/删除/合并）
await admin.branches.create({name: 'dev', sourceBranch: 'main', description: '开发分支'})
const branches = await admin.branches.list()
await admin.branches.merge({sourceBranch: 'dev', targetBranch: 'main', conflictStrategy: 'OVERWRITE'})
await admin.branches.delete('dev')

// 管理端 GraphQL
const {data} = await admin.graphql.execute(`{ Student { id name } }`)

// 流程定义管理（设计态，仅 admin）
await admin.flow.definitions.create({flowKey: 'order_process', flowName: '订单流程'})
await admin.flow.definitions.deploy('fm_001')
// 流程实例管理
const {list} = await admin.flow.instances.list({status: 1})
```

### 选定项目 `.project(id)`

管理端同样支持 `.project(id)` 选定项目，视图包含 data/functions/storage/graphql/buckets/flow， 不含 projects/users/apiKeys
等全局管理命名空间：

```typescript
const demo = admin.project('demo')
await demo.functions.deploy('myFn', {'index.ts': '...'})
await demo.functions.invoke('myFn', {key: 'value'})
await demo.buckets.create({name: 'my-bucket'})
await demo.flow.definitions.deploy('fm_001')
await demo.flow.instances.list({status: 1})
await demo.graphql.execute(`{ Student { id } }`)
```

> `.project(id)` 不影响 admin 实例的默认 projectId，可在多项目间切换而无需重复传参。

## 认证

### API Key（scope 区分）

API Key 通过 `scope` 字段区分权限范围，格式为 `fm_ak_{scope}_{random}`：

- `fm_ak_open_xxx` — open scope，可访问 Open API（终端用户场景）
- `fm_ak_admin_xxx` — admin scope，可访问 Admin API（管理场景）

```typescript
// Open API
const client = new FlexmodelClient({ apiKey: 'fm_ak_open_xxx', projectId: 'demo' })

// Admin API
const admin = new FlexmodelAdminClient({ apiKey: 'fm_ak_admin_xxx' })
```

SDK 自动将 API Key 注入为 `Authorization: Bearer fm_ak_xxx` 请求头。跨 surface 的凭证会被后端拒绝（open key 不能访问 admin
API，反之亦然）。

### IdP Bearer token（Open API）

对于配置了项目 IdP（OIDC）的场景，可直接传入 IdP 签发的 token，优先级高于 apiKey：

```typescript
const client = new FlexmodelClient({ projectId: 'demo' })
client.setAuthToken('idp-issued-jwt-token')

await client.data.from('Student').findMany()
```

### 系统 JWT（Admin API）

管理后台用户登录后获得的 JWT：

```typescript
const admin = new FlexmodelAdminClient({ projectId: 'demo' })
admin.setAuthToken('system-jwt-token')
```

### 匿名访问

当项目未配置 IdP 时，Open API 允许匿名访问（无需任何凭证）：

```typescript
const client = new FlexmodelClient({ projectId: 'demo' })
// 直接调用，后端判定为 anonymous
```

## 客户端初始化

### FlexmodelClient（Open API）

```typescript
new FlexmodelClient(options?: FlexmodelClientOptions)
```

| 参数          | 类型                    | 必填 | 说明                                       |
|---------------|-------------------------|------|--------------------------------------------|
| `baseURL`     | `string`                | 否   | API 地址，浏览器默认同源，Node/Deno 需提供 |
| `apiKey`      | `string`                | 否   | open scope API Key                         |
| `authToken`   | `string`                | 否   | IdP Bearer token（优先级高于 apiKey）      |
| `projectId`   | `string`                | 否   | 默认项目 ID                                |
| `routingMode` | `'path' \| 'subdomain'` | 否   | 路由模式，默认 `path`                      |

### FlexmodelAdminClient（Admin API）

```typescript
new FlexmodelAdminClient(options?: AdminClientOptions)
```

| 参数        | 类型     | 必填 | 说明                          |
|-------------|----------|------|-------------------------------|
| `baseURL`   | `string` | 否   | API 地址                      |
| `apiKey`    | `string` | 否   | admin scope API Key           |
| `authToken` | `string` | 否   | 系统 JWT（优先级高于 apiKey） |
| `projectId` | `string` | 否   | 默认项目 ID                   |

## 路由模式

### path 模式（默认）

多租户资源通过路径段访问，SDK 路径含 `/api/open/{projectId}` 前缀：

```
数据:    /api/open/{projectId}/models/{model}/records
存储:    /api/open/{projectId}/buckets/{bucket}/objects
GraphQL: /api/open/{projectId}/graphql
流程:    /api/open/{projectId}/flows/...
函数:    /open/{projectId}/functions/{name}  → Deno Runtime 直连
```

### subdomain 模式

projectId 从 Host 提取，SDK 路径不含前缀：

```typescript
const client = new FlexmodelClient({
  baseURL: 'https://demo.example.com',
  apiKey: 'fm_ak_open_xxx',
  projectId: 'demo',
  routingMode: 'subdomain',
})

// 路径为 /models/Student/records（不含 /api/open/demo）
await client.data.from('Student').findMany()

// 函数直调路径为 /functions/myFn
await client.functions.invoke('myFn', {})
```

## 数据操作命名空间

两个客户端都提供 `data` 命名空间，路径前缀不同（open → `/api/open`，admin → `/api/projects`），API 完全一致。

### `client.data.from(model)`

显式选择目标模型，返回 `ModelHandle`：

```typescript
const handle = client.data.from('Student')
await handle.findMany({ where: { age: { _eq: 18 } } })
```

### `client.data.Student`（Proxy 属性访问）

Proxy 拦截属性访问，运行时等价于 `from()`：

```typescript
await client.data.Student.findMany({ where: { age: { _eq: 18 } } })
```

通过 `schema<T>()` 获得模型级类型推断后，IDE 自动补全模型名和字段名。

### CRUD 示例

```typescript
// 查询
const { list, total } = await client.data.from('Student').findMany({
  where: { classId: { _eq: 1 }, age: { _gt: 15 } },
  orderBy: 'name',
  page: 1,
  size: 20,
})

// 获取单条
const student = await client.data.from('Student').findOne('001', { expand: ['classId'] })

// 创建
const created = await client.data.from('Student').create({ name: 'Alice', age: 16, classId: 1 })

// 批量创建
const batch = await client.data.from('Student').createMany([
  { name: 'Alice', age: 16 },
  { name: 'Bob', age: 17 },
])

// 更新（全量替换）
await client.data.from('Student').update(1, { data: { name: 'Alicia' } })

// 批量更新（每条记录必须包含 id 字段）
await client.data.from('Student').updateMany({ data: [
  { id: 1, name: 'Alicia' },
  { id: 2, name: 'Bob Updated' },
] })

// 更新（部分合并）
await client.data.from('Student').merge(1, { data: { name: 'Alicia' } })

// 删除
await client.data.from('Student').delete(1)

// 批量删除
await client.data.from('Student').deleteMany({ ids: [1, 2, 3] })

// 计数
const count = await client.data.from('Student').count({ where: { age: { _gt: 18 } } })
```

### ModelHandle 便捷方法

| 方法                    | HTTP     | 说明                        |
|-------------------------|----------|-----------------------------|
| `.findMany(opts?)`      | `GET`    | 分页查询，返回 `PageDTO<T>` |
| `.findOne(id, opts?)`   | `GET`    | 按 ID 获取单条记录          |
| `.create(data)`         | `POST`   | 创建单条记录                |
| `.createMany(data[])`   | `POST`   | 批量创建记录，返回 `T[]`    |
| `.update(id, { data })` | `PUT`    | 全量更新                    |
| `.updateMany({ data })` | `PUT`    | 批量更新，每条记录必须含 id |
| `.merge(id, { data })`  | `PATCH`  | 部分更新                    |
| `.delete(id)`           | `DELETE` | 删除记录                    |
| `.deleteMany({ ids })`  | `DELETE` | 批量删除                    |
| `.count(opts?)`         | `GET`    | 计数，返回 `number`         |
| `.query()`              | —        | 返回链式构建器（高级路径）  |

### findMany 选项

```typescript
interface FindManyOptions<T> {
  where?: FilterNode           // 过滤条件
  orderBy?: SortInput          // 排序
  page?: number                // 页码（默认 1）
  size?: number                // 每页条数（默认 15）
  expand?: FieldSelection      // 关联加载
  select?: FieldSelection      // 投影字段
}
```

**排序简写**：`'name'` → ASC，`'name:DESC'` → DESC，也支持 `SortItem` 对象和数组。

```typescript
await client.data.from('Student').findMany({
  where: { age: { _gte: 18 } },
  orderBy: 'name:DESC',
  page: 1,
  size: 20,
  expand: ['classId', 'courseIds'],
})
```

## 边缘函数（Functions）

Open client 的 `functions` 命名空间直连 Deno Runtime 调用边缘函数，不经过 Java 代理。凭证由 Deno 通过 Java
`/api/edge/validate` 校验。

```typescript
// 直调 Deno Runtime
const result = await client.functions.invoke('myFn', { key: 'value' })
```

| 路由模式  | 调用路径                                      |
|-----------|-----------------------------------------------|
| path      | `{baseURL}/open/{projectId}/functions/{name}` |
| subdomain | `{baseURL}/functions/{name}`                  |

> Admin client 的 `functions` 命名空间同时提供管理操作（deploy/delete/list/get）和调用（invoke），均走 admin 路径
> `/api/projects/{projectId}/functions/...`。

## 对象存储（Storage）

两个客户端都提供 `storage` 命名空间进行对象读写，区别仅在路径前缀。对象级操作（上传/下载/列出/删除）：

```typescript
// 列出对象
const files = await client.storage.list('my-bucket', 'photos/')

// 上传
await client.storage.upload('my-bucket', 'photo.jpg', fileBlob)

// 下载
const blob = await client.storage.download('my-bucket', 'photo.jpg')

// 获取元数据
const meta = await client.storage.head('my-bucket', 'photo.jpg')

// 删除
await client.storage.delete('my-bucket', 'photo.jpg')
```

## GraphQL

两个客户端都提供 `graphql` 命名空间执行 GraphQL 查询，区别仅在路径前缀（open → `/api/open`，admin → `/api/projects`）：

```typescript
const result = await client.graphql.execute(`{ Student { id name age } }`)

// 带变量
const result = await client.graphql.execute(
  `query GetStudent($id: ID!) { Student(id: $id) { name } }`,
  { id: '001' },
)
```

## 管理命名空间（Admin API）

`FlexmodelAdminClient` 提供以下管理命名空间：

### `admin.projects`

```typescript
const projects = await admin.projects.list()
const project = await admin.projects.get('demo')
await admin.projects.create({ name: 'New Project' })
await admin.projects.update('demo', { name: 'Updated' })
await admin.projects.delete('demo')
```

### `admin.users`

```typescript
const users = await admin.users.list()
await admin.users.create({ username: 'alice' })
await admin.users.delete('user-001')
```

### `admin.apiKeys`

```typescript
const apiKeys = await admin.apiKeys.list()
const key = await admin.apiKeys.create({ name: 'my-key', scope: 'open', readOnly: false })
await admin.apiKeys.regenerate('key-id')
await admin.apiKeys.delete('key-id')
```

### `admin.functions`（管理操作）

```typescript
const {list, total} = await admin.functions.list()            // 使用默认 projectId
const {list: filtered} = await admin.functions.list({       // 按名称过滤 + 分页
    name: 'order',
    page: 1,
    size: 10,
})
const {list: cross} = await admin.project('other-project').functions.list()  // 选定其他项目
const fn = await admin.functions.get('myFn')
await admin.functions.deploy('myFn', {
    'index.ts': 'export default async (req) => req.json()',
})
await admin.functions.delete('myFn')

// 调用边缘函数（admin 路径）
const result = await admin.functions.invoke('myFn', {key: 'value'})
```

> projectId 通过构造函数 / `configureAdmin()` / `setProjectId()` 配置默认值，或通过 `.project(id)` 选定项目。方法签名不含
> projectId 参数。

### `admin.buckets`（Bucket 管理）

Bucket CRUD（对象级操作使用 `admin.storage`）：

```typescript
const buckets = await admin.buckets.list()
const bucket = await admin.buckets.get('my-bucket')
await admin.buckets.create({name: 'my-bucket', description: '示例'})
await admin.buckets.update('my-bucket', {name: 'my-bucket', description: '已更新'})
await admin.buckets.delete('my-bucket')           // force=false
await admin.buckets.delete('my-bucket', true)     // 强制删除（含对象）
```

### `admin.branches`（分支管理）

模型分支的创建、列表、删除与合并：

```typescript
const branches = await admin.branches.list()
await admin.branches.create({name: 'dev', sourceBranch: 'main', description: '开发分支'})
await admin.branches.delete('dev')
// 合并：将 dev 的模型结构和数据合并到 main，冲突时覆盖
await admin.branches.merge({
    sourceBranch: 'dev',
    targetBranch: 'main',
    conflictStrategy: 'OVERWRITE',  // 'OVERWRITE' 覆盖 | 'SKIP' 跳过
})
```

### `admin.graphql`

管理端 GraphQL 查询，走 admin 路径：

```typescript
const {data} = await admin.graphql.execute(`{ Student { id name } }`)
```

## 服务编排（流程）Flow

服务编排命名空间按 API surface 分为两个层级：

| 客户端                 | 命名空间      | 能力                                                    |
|------------------------|---------------|---------------------------------------------------------|
| `FlexmodelClient`      | `client.flow` | **运行态**：实例查询/终止、流程启动/提交/回滚、历史查询 |
| `FlexmodelAdminClient` | `admin.flow`  | 运行态 + **设计态**：流程定义增删改查与部署             |

> Open client 的 `flow` 仅含 `instances` 与 `execution` 子命名空间， **不含 `definitions`**——从类型层面保证终端用户无法访问设计态接口。

### 流程实例（`flow.instances`）

```typescript
// 列表查询（支持过滤与分页）
const {list, total} = await client.flow.instances.list({
    flowModuleId: 'fm_001', status: 1, page: 1, size: 20,
})

// 详情
const inst = await client.flow.instances.get('flow_inst_001')

// 终止（effectiveForSubFlowInstance 控制是否对子流程生效）
await client.flow.instances.terminate('flow_inst_001', true)
```

### 流程执行（`flow.execution`）

```typescript
// 启动流程实例
const startResult = await client.flow.execution.start({
    flowModuleId: 'fm_001',
    variables: {orderId: 'ORD-1001'},
})

// 提交任务
await client.flow.execution.commit(startResult.flowInstanceId!, {
    variables: {approved: true},
})

// 回滚任务
await client.flow.execution.rollback(startResult.flowInstanceId!, {taskInstanceId: 'ti_001'})

// 历史用户任务
const tasks = await client.flow.execution.getHistoryUserTasks('flow_inst_001')

// 历史元素（流程快照）
const elements = await client.flow.execution.getHistoryElements('flow_inst_001')
```

### 流程定义（`admin.flow.definitions`，仅 Admin）

```typescript
// 列表
const {list} = await admin.flow.definitions.list({flowName: '订单'})

// 详情（可指定 flowDeployId 查看某个部署版本）
const detail = await admin.flow.definitions.get('fm_001', 'fd_001')

// 创建
await admin.flow.definitions.create({flowKey: 'order_process', flowName: '订单流程', remark: '处理订单'})

// 更新（含流程模型 JSON）
await admin.flow.definitions.update('fm_001', {flowModel: '{}', flowName: '订单流程 v2'})

// 删除
await admin.flow.definitions.delete('fm_001')

// 部署
await admin.flow.definitions.deploy('fm_001')
```

### 流程路径映射

| 客户端 | 路径前缀                              |
|--------|---------------------------------------|
| Open   | `/api/open/{projectId}/flows/...`     |
| Admin  | `/api/projects/{projectId}/flows/...` |

## 过滤器

### 操作符

| 类别   | 操作符                                               |
|--------|------------------------------------------------------|
| 比较   | `_eq` `_ne` `_gt` `_gte` `_lt` `_lte`                |
| 集合   | `_in` `_nin` `_between` `_notBetween`                |
| 字符串 | `_contains` `_notContains` `_startsWith` `_endsWith` |
| 空值   | `_null` `_notNull`                                   |
| 逻辑   | `_and` `_or`                                         |

```typescript
await client.data.from('Student').findMany({
  where: {
    _and: [{ classId: { _eq: 1 } }, { age: { _gt: 15 } }],
  },
})
```

### 便捷函数式构造

```typescript
import { filterEq, filterGt, filterOr, filterAnd } from '@flexmodel/sdk'

const where = filterOr(
  filterAnd(filterEq('classId', 1), filterGt('age', 15)),
  filterAnd(filterEq('classId', 2), filterLt('age', 12)),
)

await client.data.from('Student').findMany({ where })
```

## 链式构建器（高级路径）

复杂查询场景可使用 `ModelHandle.query()` 创建链式构建器：

```typescript
const result = await client.data.from('Student').query()
  .eq('age', 18)
  .gt('score', 60)
  .where((f) => f.or(f.eq('classId', 1), f.eq('classId', 2)))
  .orderBy('name')
  .expand('class', 'teacher')
  .page(1, 20)
  .execute()
```

### 链式构建器方法

| 类别 | 方法 | 说明 |
|------|------|------|
| **操作入口** | `.select(...fields)` | 查询（可选投影） |
| | `.insert(data)` | 插入 |
| | `.update(id)` | 全量更新 |
| | `.merge(id)` | 部分更新 |
| | `.delete(id?)` | 删除 |
| | `.count()` | 计数 |
| **过滤器** | `.eq/.ne/.gt/.gte/.lt/.lte/.in/.nin/.between/.contains/.notContains/.startsWith/.endsWith` | 链式追加过滤条件 |
| **逻辑组合** | `.where(fn)` | 函数式复杂条件 |
| | `.filter(raw)` | 原始 filter 对象 |
| **排序** | `.orderBy(field, dir)` | 排序 |
| **关联加载** | `.expand(...fields)` | 关联加载 |
| **分页** | `.page(num, size)` | 分页 |
| **数据设置** | `.set(data)` | update/merge 的数据 |
| **终端方法** | `.execute()` | 执行，返回取决于操作类型 |
| | `.single()` | 获取第一条，无匹配返回 null |

## 单例与便捷导出

SDK 预初始化了两个单例，适合在浏览器/边缘函数中直接使用：

```typescript
import { flexmodelClient, adminClient, configure, configureAdmin, data } from '@flexmodel/sdk'

// 配置 Open API 单例
configure({
  baseURL: 'https://api.example.com',
  apiKey: 'fm_ak_open_xxx',
  projectId: 'demo',
})

// 使用 data 便捷导出（等价于 flexmodelClient.data）
const students = await data.Student.findMany()

// 调用函数
const result = await flexmodelClient.functions.invoke('myFn', {})

// 配置 Admin API 单例
configureAdmin({
  baseURL: 'https://api.example.com',
  apiKey: 'fm_ak_admin_xxx',
})
const projects = await adminClient.projects.list()
```

## 类型安全

通过 `schema<T>()` 获得模型级类型推断：

```typescript
interface Student {
  id: number
  name: string
  age: number
  classId: number
}

interface MySchema {
  Student: Student
}

const db = client.schema<MySchema>()

// db.data.Student 有类型推断
db.data.Student.findMany({ where: { age: { _eq: 18 } } })
db.data.Student.findOne('001')
```

## 错误处理

```typescript
import { FlexmodelApiError, FlexmodelAuthError } from '@flexmodel/sdk'

try {
  await client.data.from('Student').findOne(999)
} catch (err) {
  if (err instanceof FlexmodelApiError) {
    console.log(err.status, err.code, err.message)
  }
  if (err instanceof FlexmodelAuthError) {
    // API Key 无效或无权限
    console.log(err.message)
  }
}
```

错误类层级：
- `FlexmodelError` — 基类
- `FlexmodelApiError` — 业务错误（非 2xx 且非 401）
- `FlexmodelAuthError` — 认证错误（401）

## 跨环境支持

SDK 零外部依赖，仅使用 `fetch` 等标准 API：
- **浏览器** — 直接可用
- **Node.js** — Node 18+ 已内置 fetch
- **Deno** — 直接可用（边缘函数 Worker 中使用）

## 模块结构

```
flexmodel-sdks/typescript/
├── src/
│   ├── index.ts              # 主入口，导出所有公共 API
│   ├── client.ts             # FlexmodelClient + FlexmodelAdminClient + 单例
│   ├── data-namespace.ts     # DataNamespace — Proxy 命名空间
│   ├── model-handle.ts       # ModelHandle — 便捷 CRUD 方法
│   ├── query-builder.ts      # FluentQueryBuilder — 链式构建器
│   ├── filter-builder.ts     # 过滤器构造函数 + FilterFn
│   ├── filter-serializer.ts  # 过滤器/排序序列化
│   ├── functions-namespace.ts # 边缘函数直调（Open API）
│   ├── storage-namespace.ts  # 对象存储（对象级操作）
│   ├── graphql-namespace.ts  # GraphQL 查询
│   ├── flow-namespace.ts     # 服务编排：FlowNamespace(admin)/OpenFlowNamespace(open)
│   ├── admin-namespaces.ts   # 管理命名空间：projects/users/apiKeys/functions/buckets
│   ├── http.ts               # HTTP 传输层（fetch wrapper）
│   ├── types.ts              # 公共类型定义
│   ├── errors.ts             # 错误类
│   └── type-helpers.ts       # Schema<T>, RelationToOne<T>, RelationToMany<T>
├── tests/
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## 开发

```bash
npm install
npm test          # 运行测试
npm run typecheck # 类型检查
npm run build     # 构建
```

## License

MIT
