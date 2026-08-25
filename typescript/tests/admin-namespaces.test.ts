import {describe, it, expect, vi, beforeEach} from 'vitest'
import {FlexmodelAdminClient} from '../src/client'
import {
    AdminFunctionsNamespace,
    BucketsNamespace,
    BranchesNamespace,
    FlowNamespace,
} from '../src/index'
import {StorageNamespace, GraphQLNamespace} from '../src/index'

function mockFetch(responseBody: unknown = {}, status = 200) {
    const mock = vi.fn().mockResolvedValue({
        ok: status >= 200 && status < 300,
        status,
        json: () => Promise.resolve(responseBody),
        statusText: status === 200 ? 'OK' : 'Error',
        blob: () => Promise.resolve(new Blob(['x'])),
    })
    vi.stubGlobal('fetch', mock)
    return mock
}

function lastCall(fetchMock: ReturnType<typeof mockFetch>) {
    return fetchMock.mock.calls[fetchMock.mock.calls.length - 1]
}

beforeEach(() => {
    vi.restoreAllMocks()
})

describe('FlexmodelAdminClient: namespace presence', () => {
    it('exposes graphql, storage, buckets, flow', () => {
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})
        expect(admin.graphql).toBeInstanceOf(GraphQLNamespace)
        expect(admin.storage).toBeInstanceOf(StorageNamespace)
        expect(admin.buckets).toBeInstanceOf(BucketsNamespace)
        expect(admin.flow).toBeInstanceOf(FlowNamespace)
        expect(admin.functions).toBeInstanceOf(AdminFunctionsNamespace)
        expect(admin.branches).toBeInstanceOf(BranchesNamespace)
    })
})

describe('FlexmodelAdminClient.graphql (admin path)', () => {
    it('executes query against /api/projects/{projectId}/graphql', async () => {
        const fetchMock = mockFetch({data: {Student: [{id: 1}]}})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.graphql.execute('{ Student { id } }')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/graphql')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).query).toBe('{ Student { id } }')
    })
})

describe('FlexmodelAdminClient.storage (admin path)', () => {
    it('list objects hits admin bucket path', async () => {
        const fetchMock = mockFetch([{name: 'a.txt'}])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.storage.list('my-bucket', 'photos/')

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/buckets/my-bucket/objects')
        expect(new URL(url).searchParams.get('prefix')).toBe('photos/')
    })
})

describe('FlexmodelAdminClient.buckets', () => {
    it('list buckets', async () => {
        const fetchMock = mockFetch([{name: 'b1'}])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.buckets.list()

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/buckets')
        expect(init.method).toBe('GET')
    })

    it('create bucket', async () => {
        const fetchMock = mockFetch({name: 'new-bucket'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.buckets.create({name: 'new-bucket'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/buckets')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).name).toBe('new-bucket')
    })

    it('delete bucket with force', async () => {
        const fetchMock = mockFetch(undefined, 204)
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.buckets.delete('old-bucket', true)

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/buckets/old-bucket')
        expect(init.method).toBe('DELETE')
        expect(new URL(url).searchParams.get('force')).toBe('true')
    })
})

describe('FlexmodelAdminClient.branches', () => {
    it('list branches', async () => {
        const fetchMock = mockFetch([{name: 'main'}, {name: 'dev'}])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.branches.list()

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/branches')
        expect(init.method).toBe('GET')
    })

    it('create branch', async () => {
        const fetchMock = mockFetch({name: 'dev'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.branches.create({name: 'dev', sourceBranch: 'main'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/branches')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string)).toEqual({name: 'dev', sourceBranch: 'main'})
    })

    it('delete branch', async () => {
        const fetchMock = mockFetch(undefined, 200)
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.branches.delete('dev')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/branches/dev')
        expect(init.method).toBe('DELETE')
    })

    it('merge branch', async () => {
        const fetchMock = mockFetch(undefined, 200)
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.branches.merge({sourceBranch: 'dev', targetBranch: 'main', conflictStrategy: 'OVERWRITE'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/branches/merge')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string)).toEqual({
            sourceBranch: 'dev',
            targetBranch: 'main',
            conflictStrategy: 'OVERWRITE',
        })
    })

    it('.project(id) scopes branches', async () => {
        const fetchMock = mockFetch([])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})

        await admin.project('explicit-project').branches.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/explicit-project/branches')
    })

    it('requires projectId when none set', async () => {
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        await expect(admin.branches.list()).rejects.toThrow(/projectId is required/)
    })
})

describe('FlexmodelAdminClient.functions.invoke', () => {
    it('invokes function via admin path', async () => {
        const fetchMock = mockFetch({ok: true})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.functions.invoke('myFn', {key: 'value'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/functions/myFn/invoke')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string)).toEqual({key: 'value'})
    })

    it('.project(id) scopes invoke', async () => {
        const fetchMock = mockFetch({ok: true})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})

        await admin.project('explicit-project').functions.invoke('myFn', {key: 'value'})

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/explicit-project/functions/myFn/invoke')
    })

    it('requires projectId when none set', async () => {
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        await expect(admin.functions.invoke('myFn')).rejects.toThrow(/projectId is required/)
    })
})

describe('FlexmodelAdminClient.functions.list', () => {
    it('list uses options object with name filter + default projectId', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.functions.list({name: 'myFn', page: 2, size: 5})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/functions')
        expect(init.method).toBe('GET')
        expect(new URL(url).searchParams.get('name')).toBe('myFn')
        expect(new URL(url).searchParams.get('page')).toBe('2')
        expect(new URL(url).searchParams.get('size')).toBe('5')
    })

    it('.project(id) scopes list', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})

        await admin.project('explicit-project').functions.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/explicit-project/functions')
    })

    it('list without projectId or default throws', async () => {
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        await expect(admin.functions.list()).rejects.toThrow(/projectId is required/)
    })
})

describe('FlexmodelAdminClient.flow.definitions', () => {
    it('list flows with pagination params', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.list({flowName: 'order', page: 2, size: 10})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows')
        expect(init.method).toBe('GET')
        expect(new URL(url).searchParams.get('page')).toBe('2')
        expect(new URL(url).searchParams.get('size')).toBe('10')
        expect(new URL(url).searchParams.get('flowName')).toBe('order')
    })

    it('create flow', async () => {
        const fetchMock = mockFetch({errCode: 0, errMsg: 'success', flowModuleId: 'fm_001'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.create({flowKey: 'order_process', flowName: '订单流程'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).flowKey).toBe('order_process')
    })

    it('update flow', async () => {
        const fetchMock = mockFetch({errCode: 0, errMsg: 'success'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.update('fm_001', {flowModel: '{}'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/fm_001')
        expect(init.method).toBe('PUT')
    })

    it('delete flow', async () => {
        const fetchMock = mockFetch(undefined, 204)
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.delete('fm_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/fm_001')
        expect(init.method).toBe('DELETE')
    })

    it('deploy flow', async () => {
        const fetchMock = mockFetch({errCode: 0, flowModuleId: 'fm_001', flowDeployId: 'fd_001'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.deploy('fm_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/fm_001/deploy')
        expect(init.method).toBe('POST')
    })

    it('get flow module detail with flowDeployId', async () => {
        const fetchMock = mockFetch({flowModuleId: 'fm_001', flowModel: '{}'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.definitions.get('fm_001', 'fd_001')

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/fm_001')
        expect(new URL(url).searchParams.get('flowDeployId')).toBe('fd_001')
    })
})

describe('FlexmodelAdminClient.flow.instances', () => {
    it('list instances', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.instances.list({status: 1})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances')
        expect(init.method).toBe('GET')
        expect(new URL(url).searchParams.get('status')).toBe('1')
    })

    it('get instance', async () => {
        const fetchMock = mockFetch({flowInstanceId: 'fi_001'})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.instances.get('fi_001')

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001')
    })

    it('terminate instance', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 3})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.instances.terminate('fi_001', false)

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001/terminate')
        expect(init.method).toBe('POST')
        expect(new URL(url).searchParams.get('effectiveForSubFlowInstance')).toBe('false')
    })
})

describe('FlexmodelAdminClient.flow.execution', () => {
    it('start process', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.execution.start({flowModuleId: 'fm_001'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/start')
        expect(init.method).toBe('POST')
    })

    it('commit task', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.execution.commit('fi_001', {variables: {approved: true}})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001/commit')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).variables).toEqual({approved: true})
    })

    it('rollback task', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.execution.rollback('fi_001', {taskInstanceId: 'ti_001'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001/rollback')
        expect(init.method).toBe('POST')
    })

    it('get history user tasks', async () => {
        const fetchMock = mockFetch([])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.execution.getHistoryUserTasks('fi_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001/user-tasks')
        expect(init.method).toBe('GET')
    })

    it('get history elements', async () => {
        const fetchMock = mockFetch([])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.flow.execution.getHistoryElements('fi_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/demo/flows/instances/fi_001/elements')
        expect(init.method).toBe('GET')
    })
})

describe('FlexmodelAdminClient.flow: projectId resolution', () => {
    it('requires projectId when none set', async () => {
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        await expect(admin.flow.definitions.list()).rejects.toThrow(/projectId is required/)
    })

    it('.project(id) scopes flow namespace', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await admin.project('other-project').flow.definitions.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/other-project/flows')
    })

    it('setProjectId propagates to flow namespace', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        admin.setProjectId('late-project')

        await admin.flow.definitions.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/late-project/flows')
    })

    it('setProjectId propagates to storage/graphql/buckets', async () => {
        const fetchMock = mockFetch([])
        const admin = new FlexmodelAdminClient({baseURL: 'http://localhost:8080'})
        admin.setProjectId('late-project')

        await admin.buckets.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/projects/late-project/buckets')
    })
})
