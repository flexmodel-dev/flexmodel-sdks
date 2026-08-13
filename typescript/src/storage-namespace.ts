// ============================================================
// Flexmodel SDK — StorageNamespace (Open API)
//
// Object storage operations: upload, download, list, delete, metadata.
// Maps to backend OpenStorageResource:
//   GET    /open/{projectId}/buckets/{bucket}/objects
//   GET    /open/{projectId}/buckets/{bucket}/objects/{path}
//   HEAD   /open/{projectId}/buckets/{bucket}/objects/{path}
//   GET    /open/{projectId}/buckets/{bucket}/objects/{path}/metadata
//   PUT    /open/{projectId}/buckets/{bucket}/objects/{path}
//   DELETE /open/{projectId}/buckets/{bucket}/objects/{path}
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

    private resolveProjectId(projectId?: string): string {
        const pid = projectId ?? this.defaultProjectId
        if (!pid) {
            throw new Error('projectId is required for storage operations. Set it via FlexmodelClient({ projectId }).')
        }
        return pid
    }

    private objectPath(projectId: string, bucketName: string, path?: string): string {
        const base = `${this.projectBasePath(projectId)}/buckets/${bucketName}/objects`
        return path ? `${base}/${path}` : base
    }

    /**
     * 列出 bucket 中的对象。
     *
     * @example
     * const files = await client.storage.list('my-bucket', 'photos/')
     */
    async list(bucketName: string, prefix?: string, projectId?: string): Promise<FileItem[]> {
        const pid = this.resolveProjectId(projectId)
        const path = this.objectPath(pid, bucketName)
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
    async download(bucketName: string, path: string, projectId?: string): Promise<Blob> {
        const pid = this.resolveProjectId(projectId)
        const fullPath = this.objectPath(pid, bucketName, path)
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
    async head(bucketName: string, path: string, projectId?: string): Promise<FileItem | null> {
        const pid = this.resolveProjectId(projectId)
        const fullPath = this.objectPath(pid, bucketName, path)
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
    async getMetadata(bucketName: string, path: string, projectId?: string): Promise<FileItem> {
        const pid = this.resolveProjectId(projectId)
        const fullPath = `${this.objectPath(pid, bucketName, path)}/metadata`
        return this.http.request<FileItem>('GET', fullPath)
    }

    /**
     * 上传文件。
     *
     * @example
     * await client.storage.upload('my-bucket', 'photo.jpg', fileBlob)
     */
    async upload(bucketName: string, path: string, body: Blob | ArrayBuffer | string, projectId?: string): Promise<void> {
        const pid = this.resolveProjectId(projectId)
        const fullPath = this.objectPath(pid, bucketName, path)
        await this.http.request<void>('PUT', fullPath, {body, headers: {'content-type': 'application/octet-stream'}})
    }

    /**
     * 删除对象。
     *
     * @example
     * await client.storage.delete('my-bucket', 'photo.jpg')
     */
    async delete(bucketName: string, path: string, projectId?: string): Promise<void> {
        const pid = this.resolveProjectId(projectId)
        const fullPath = this.objectPath(pid, bucketName, path)
        await this.http.request<void>('DELETE', fullPath)
    }
}
