// ============================================================
// Flexmodel SDK — StorageNamespace (Open API)
//
// Object storage operations: upload, download, list, delete, metadata.
// Maps to backend OpenStorageResource / BucketResource:
//   GET    /{...}/buckets/{bucket}/objects
//   GET    /{...}/buckets/{bucket}/objects/{path}
//   HEAD   /{...}/buckets/{bucket}/objects/{path}
//   GET    /{...}/buckets/{bucket}/objects/{path}/metadata
//   PUT    /{...}/buckets/{bucket}/objects/{path}
//   DELETE /{...}/buckets/{bucket}/objects/{path}
//
// projectId 通过构造函数或客户端 .project(id) 绑定，方法签名不含 projectId 参数。
// ============================================================

import type {HttpTransport} from './http.js'
import type {ProjectBasePathBuilder} from './model-handle.js'

/** 文件元数据 */
export interface FileItem {
    name: string
    size?: number
    lastModified?: string

    [key: string]: unknown
}

export class StorageNamespace {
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
            throw new Error('projectId is required for storage operations. Set it via FlexmodelClient({ projectId }) or .project(id).')
        }
        return pid
    }

    private objectPath(bucketName: string, path?: string): string {
        const base = `${this.projectBasePath(this.resolveProjectId())}/buckets/${bucketName}/objects`
        return path ? `${base}/${path}` : base
    }

    /**
     * 列出 bucket 中的对象。
     *
     * @example
     * const files = await client.storage.list('my-bucket', 'photos/')
     * const files = await client.project('demo').storage.list('my-bucket')
     */
    async list(bucketName: string, prefix?: string): Promise<FileItem[]> {
        const path = this.objectPath(bucketName)
        const params: Record<string, string> = {}
        if (prefix) params['prefix'] = prefix
        return this.http.request<FileItem[]>('GET', path, {params})
    }

    /**
     * 下载对象，返回 Blob。
     *
     * @example
     * const blob = await client.storage.download('my-bucket', 'photo.jpg')
     */
    async download(bucketName: string, path: string): Promise<Blob> {
        const fullPath = this.objectPath(bucketName, path)
        const url = this.http.buildUrl(fullPath)
        const response = await fetch(url, {
            headers: this.http.authHeaders(),
        })
        if (!response.ok) {
            throw new Error(`Download failed: ${response.status}`)
        }
        return response.blob()
    }

    /**
     * 获取对象元数据（HEAD 请求）。
     *
     * @example
     * const meta = await client.storage.head('my-bucket', 'photo.jpg')
     */
    async head(bucketName: string, path: string): Promise<FileItem | null> {
        const fullPath = this.objectPath(bucketName, path)
        const url = this.http.buildUrl(fullPath)
        const response = await fetch(url, {
            method: 'HEAD',
            headers: this.http.authHeaders(),
        })
        if (!response.ok) return null
        return {
            name: path,
            size: response.headers.get('Content-Length') ? Number(response.headers.get('Content-Length')) : undefined,
            lastModified: response.headers.get('Last-Modified') ?? undefined,
        }
    }

    /**
     * 获取对象元数据（GET /metadata）。
     *
     * @example
     * const meta = await client.storage.getMetadata('my-bucket', 'photo.jpg')
     */
    async getMetadata(bucketName: string, path: string): Promise<FileItem> {
        const fullPath = `${this.objectPath(bucketName, path)}/metadata`
        return this.http.request<FileItem>('GET', fullPath)
    }

    /**
     * 上传文件。
     *
     * @example
     * await client.storage.upload('my-bucket', 'photo.jpg', fileBlob)
     */
    async upload(bucketName: string, path: string, body: Blob | ArrayBuffer | string): Promise<void> {
        const fullPath = this.objectPath(bucketName, path)
        await this.http.request<void>('PUT', fullPath, {body, headers: {'content-type': 'application/octet-stream'}})
    }

    /**
     * 删除对象。
     *
     * @example
     * await client.storage.delete('my-bucket', 'photo.jpg')
     */
    async delete(bucketName: string, path: string): Promise<void> {
        const fullPath = this.objectPath(bucketName, path)
        await this.http.request<void>('DELETE', fullPath)
    }
}
