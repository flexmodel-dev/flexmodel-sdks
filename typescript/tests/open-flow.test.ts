import {describe, it, expect, vi, beforeEach} from 'vitest'
import {FlexmodelClient, flexmodelClient, configure} from '../src/client'
import {OpenFlowNamespace} from '../src/flow-namespace'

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

describe('FlexmodelClient.flow', () => {
    it('exposes an OpenFlowNamespace', () => {
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})
        expect(client.flow).toBeInstanceOf(OpenFlowNamespace)
    })

    it('does NOT expose design-time definitions', () => {
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})
        expect((client.flow as any).definitions).toBeUndefined()
    })
})

describe('FlexmodelClient.flow.instances (open path)', () => {
    it('list hits /api/open/{projectId}/flows/instances', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.instances.list({status: 1})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances')
        expect(init.method).toBe('GET')
        expect(new URL(url).searchParams.get('status')).toBe('1')
    })

    it('get instance hits open path', async () => {
        const fetchMock = mockFetch({flowInstanceId: 'fi_001'})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.instances.get('fi_001')

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001')
    })

    it('terminate hits open path', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 3})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.instances.terminate('fi_001', false)

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001/terminate')
        expect(init.method).toBe('POST')
        expect(new URL(url).searchParams.get('effectiveForSubFlowInstance')).toBe('false')
    })
})

describe('FlexmodelClient.flow.execution (open path)', () => {
    it('start hits open path', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.execution.start({flowModuleId: 'fm_001'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/start')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).flowModuleId).toBe('fm_001')
    })

    it('commit hits open path', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.execution.commit('fi_001', {variables: {approved: true}})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001/commit')
        expect(init.method).toBe('POST')
        expect(JSON.parse(init.body as string).variables).toEqual({approved: true})
    })

    it('rollback hits open path', async () => {
        const fetchMock = mockFetch({errCode: 0, flowInstanceId: 'fi_001', status: 1})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.execution.rollback('fi_001', {taskInstanceId: 'ti_001'})

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001/rollback')
        expect(init.method).toBe('POST')
    })

    it('getHistoryUserTasks hits open path', async () => {
        const fetchMock = mockFetch([])
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.execution.getHistoryUserTasks('fi_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001/user-tasks')
        expect(init.method).toBe('GET')
    })

    it('getHistoryElements hits open path', async () => {
        const fetchMock = mockFetch([])
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.flow.execution.getHistoryElements('fi_001')

        const [url, init] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/demo/flows/instances/fi_001/elements')
        expect(init.method).toBe('GET')
    })
})

describe('FlexmodelClient.flow: projectId resolution', () => {
    it('requires projectId when none set', async () => {
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080'})
        await expect(client.flow.instances.list()).rejects.toThrow(/projectId is required/)
    })

    it('.project(id) scopes flow namespace', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        await client.project('other-project').flow.instances.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/other-project/flows/instances')
    })

    it('.project(id) does not mutate client default', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080', projectId: 'demo'})

        // scoped call uses other-project
        await client.project('other-project').flow.instances.list()
        // subsequent direct call still uses default demo
        await client.flow.instances.list()

        const firstCall = fetchMock.mock.calls[0]
        const [url2] = lastCall(fetchMock)
        expect(new URL(firstCall[0] as string).pathname).toBe('/api/open/other-project/flows/instances')
        expect(new URL(url2).pathname).toBe('/api/open/demo/flows/instances')
    })

    it('setProjectId propagates to flow namespace', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        const client = new FlexmodelClient({baseURL: 'http://localhost:8080'})
        client.setProjectId('late-project')

        await client.flow.instances.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/late-project/flows/instances')
    })

    it('configure() propagates projectId to singleton flow', async () => {
        const fetchMock = mockFetch({total: 0, list: []})
        configure({baseURL: 'http://localhost:8080', projectId: 'configured-project'})

        await flexmodelClient.flow.instances.list()

        const [url] = lastCall(fetchMock)
        expect(new URL(url).pathname).toBe('/api/open/configured-project/flows/instances')
    })
})
